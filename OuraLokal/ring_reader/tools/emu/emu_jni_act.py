"""Fake-JNIEnv für Java_com_ouraring_ecorelibrary_EcoreWrapper_nativeCalculateActivityScore im Unicorn-Emulator.
Eingabe: Python-Dict wie ActivityInput (Kotlin-Feldnamen). Ausgabe: ActInfo-Dict (Konstruktor-Reihenfolge) + Setter-Werte."""
import struct, sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emu import Emu, symbols
from emu_corr import _import as _import_corr
from unicorn import *
from unicorn.arm_const import *

JNI_NAMES = {6: 'FindClass', 23: 'DeleteLocalRef', 28: 'NewObject', 31: 'GetObjectClass', 33: 'GetMethodID', 61: 'CallVoidMethod',
             94: 'GetFieldID', 95: 'GetObjectField', 96: 'GetBooleanField', 100: 'GetIntField', 101: 'GetLongField',
             167: 'NewStringUTF', 171: 'GetArrayLength', 173: 'GetObjectArrayElement', 176: 'NewByteArray',
             184: 'GetByteArrayElements', 192: 'ReleaseByteArrayElements', 208: 'SetByteArrayRegion', 228: 'ExceptionCheck', 15: 'ExceptionOccurred', 16: 'ExceptionDescribe', 17: 'ExceptionClear'}
ACTINFO_SIG = 'JIJIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIIZ'
ACTINFO_FIELDS = ['timestampUtc', 'timeZone', 'dayStartUtc', 'dayStartTimeZone', 'equivalentWalkingDistanceInMeters', 'nonWearTimeInMinutes', 'restingTimeInMinutes',
                  'sedentaryTimeInMinutes', 'lightActivityTimeInMinutes', 'moderateActivityTimeInMinutes', 'vigorousActivityTimeInMinutes', 'i21_unbenannt', 'steps', 'activeCalories',
                  'totalCalories', 'targetCalories', 'metMinSedentary', 'metMinLightActivity', 'metMinModerateActivity', 'metMinVigorousActivity', 'inactivityAlertCount',
                  'targetDistanceInMeters', 'score', 'sevenDayTargetScore', 'twentyFourHourInactiveTimeScore', 'twentyFourHourInactiveAlertScore', 'sevenDayExerciseFrequencyScore',
                  'sevenDayExerciseAmountScore', 'sevenDayRestScore', 'isDummyDay', 'metersToTarget', 'targetType', 'targetMultiplier', 'targetSteps', 'isUpdate']

class JniEmu(Emu):
    def __init__(self):
        super().__init__()
        self._import = self._import_heap
        uc = self.uc

        self.STUBS = self.STOP + 0x200
        for i in range(240): uc.mem_write(self.STUBS + 4 * i, b'\x70\x47\x00\xbf')
        tbl = b''.join(struct.pack('<I', (self.STUBS + 4 * i) | 1) for i in range(240))
        self.TBL = self.alloc(tbl); self.ENV = self.alloc(struct.pack('<I', self.TBL))
        uc.hook_add(UC_HOOK_CODE, self._jni_hook, begin=self.STUBS, end=self.STUBS + 4 * 240)
        self.handles = {0: None}; self.log = []
        self.strings = {}
    def _import_heap(self, name):
        uc = self.uc; r = lambda i: uc.reg_read(UC_ARM_REG_R0 + i)
        if name in ('calloc',):
            n = r(0) * r(1); p = self.alloc(b'\0' * max(n, 1), 16); uc.reg_write(UC_ARM_REG_R0, p); return
        if name in ('malloc',):
            p = self.alloc(b'\0' * max(r(0), 1), 16); uc.reg_write(UC_ARM_REG_R0, p); return
        if name in ('realloc',):
            old, n = r(0), r(1); p = self.alloc(b'\0' * max(n, 1), 16)
            if old: uc.mem_write(p, bytes(uc.mem_read(old, n)))
            uc.reg_write(UC_ARM_REG_R0, p); return
        if name in ('free',): return
        if name.startswith('pthread_') or name.startswith('__cxa_guard') or name in ('__android_log_print', '__cxa_atexit', 'fflush', 'fprintf', 'printf', 'puts', 'fputs', 'fwrite', 'vfprintf', 'snprintf', 'vsnprintf', 'sprintf', 'clock_gettime', 'gettimeofday', 'time'):
            uc.reg_write(UC_ARM_REG_R0, 0); return
        if name in ('memcmp', 'strcmp', 'strncmp'):
            if name == 'memcmp': a = bytes(uc.mem_read(r(0), r(2))); b = bytes(uc.mem_read(r(1), r(2)))
            else:
                a = self.cstr(r(0)); b = self.cstr(r(1))
                if name == 'strncmp': a, b = a[:r(2)], b[:r(2)]
            uc.reg_write(UC_ARM_REG_R0, (0 if a == b else (1 if a > b else -1)) & 0xffffffff); return
        if name in ('abort', '__assert2', '__stack_chk_fail'):
            raise RuntimeError(name)
        if name == 'strlen':
            n = 0
            while uc.mem_read(r(0) + n, 1) != b'\0': n += 1
            uc.reg_write(UC_ARM_REG_R0, n); return
        return _import_corr(self, name)
    def h(self, obj):
        k = len(self.handles) + 0x1000; self.handles[k] = obj; return k
    def cstr(self, p):
        b = b''
        while True:
            c = self.uc.mem_read(p, 1)
            if c == b'\0': return b.decode()
            b += bytes(c); p += 1
    def _jni_hook(self, uc, address, size, user_data):
        if (address - self.STUBS) % 4: return
        idx = (address - self.STUBS) // 4
        name = JNI_NAMES.get(idx)
        r = lambda i: uc.reg_read(UC_ARM_REG_R0 + i)
        sp = uc.reg_read(UC_ARM_REG_SP)
        stk = lambda i: struct.unpack_from('<I', uc.mem_read(sp + 4 * i, 4))[0]
        ret = 0
        if name == 'FindClass': ret = self.h(('class', self.cstr(r(1))))
        elif name == 'GetObjectClass': ret = self.h(('classof', r(1)))
        elif name == 'GetFieldID': ret = self.h(('field', self.cstr(r(2)), self.cstr(r(3))))
        elif name == 'GetMethodID': ret = self.h(('method', self.cstr(r(2)), self.cstr(r(3))))
        elif name in ('GetObjectField', 'GetBooleanField', 'GetIntField', 'GetLongField'):
            obj = self.handles[r(1)]; fname = self.handles[r(2)][1]
            v = obj[fname]
            if name == 'GetObjectField': ret = 0 if v is None else self.h(v)
            elif name == 'GetLongField':
                uc.reg_write(UC_ARM_REG_R1, (int(v) >> 32) & 0xffffffff); ret = int(v) & 0xffffffff
            else: ret = int(v) & 0xffffffff
        elif name == 'GetArrayLength': ret = len(self.handles[r(1)])
        elif name == 'GetObjectArrayElement': ret = self.h(self.handles[r(1)][r(2)])
        elif name == 'GetByteArrayElements':
            arr = self.handles[r(1)]; p = self.alloc(bytes(arr) if len(arr) else b'\0'); self.handles.setdefault('bufs', {})
            if r(2): uc.mem_write(r(2), b'\1')
            self.handles[('buf', p)] = r(1); ret = p
        elif name == 'ReleaseByteArrayElements':
            src = self.handles.get(('buf', r(2)))
            if src is not None:
                arr = self.handles[src]; n = len(arr); self.handles[src] = bytearray(uc.mem_read(r(2), n)) if n else arr
        elif name == 'DeleteLocalRef': pass
        elif name == 'NewStringUTF': ret = self.h(('string', self.cstr(r(1))))
        elif name == 'NewByteArray': ret = self.h(bytearray(r(1)))
        elif name == 'SetByteArrayRegion':
            arr = self.handles[r(1)]; start, n, buf = r(2), r(3), stk(0)
            arr[start:start + n] = bytes(uc.mem_read(buf, n))
        elif name == 'NewObject':
            cls = self.handles[r(1)]; mid = self.handles[r(2)]; sig = mid[2]
            args = self._varargs(sig, uc, sp)
            obj = {'class': cls, 'sig': sig, 'args': args}; self.log.append(('NewObject', cls, args)); ret = self.h(obj)
        elif name == 'CallVoidMethod':
            obj = self.handles[r(1)]; mid = self.handles[r(2)]; args = self._varargs(mid[2], uc, sp)
            obj.setdefault('calls', []).append((mid[1], [self.handles.get(a, a) if isinstance(a, int) and a in self.handles else a for a in args]))
        elif name == 'ExceptionCheck': ret = 0
        else:
            raise RuntimeError(f'JNI-Funktion {idx} ({name}) nicht implementiert')
        uc.reg_write(UC_ARM_REG_R0, ret & 0xffffffff)
    def _varargs(self, sig, uc, sp):
        """AAPCS: nach (env, obj, mid) ist NCRN=3; 64-bit-Args brauchen gerades Register-Paar → Stack (8-aligned)."""
        types = sig[1:sig.index(')')]
        out = []; ncrn = 3; nsaa = 0; stack_only = False
        for t in types:
            if t == 'J':
                nsaa = (nsaa + 7) & ~7; lo, hi = struct.unpack_from('<II', uc.mem_read(sp + nsaa, 8)); nsaa += 8; ncrn = 4
                v = lo | (hi << 32); out.append(v - (1 << 64) if v >> 63 else v)
            else:
                if ncrn < 4 and not stack_only: v = uc.reg_read(UC_ARM_REG_R0 + ncrn); ncrn += 1
                else: v = struct.unpack_from('<I', uc.mem_read(sp + nsaa, 4))[0]; nsaa += 4; stack_only = True
                if t == 'I': v = v - (1 << 32) if v >> 31 else v
                elif t == 'Z': v = bool(v & 0xff)
                out.append(v)
        return out

    def set_user(self, age=35, weight=75, gender=1, target_type=0, target_mult=1000):
        f1 = symbols['Java_com_ouraring_ecorelibrary_EcoreWrapper_nativeSetUserInfo'][0] & ~1
        f2 = symbols['Java_com_ouraring_ecorelibrary_EcoreWrapper_metSetUserInfo'][0] & ~1
        self.call(f1, (self.ENV, 1, age, weight), (gender, target_type, target_mult))
        self.call(f2, (self.ENV, 1, age, gender))
    def calculate(self, inp: dict):
        fn = symbols['Java_com_ouraring_ecorelibrary_EcoreWrapper_nativeCalculateActivityScore'][0] & ~1
        self.handles = {0: None}; self.log = []
        h_in = self.h(inp)
        r0 = self.call(fn, (self.ENV, 0x1, h_in), timeout_us=600_000_000)
        obj = self.handles.get(r0)
        if not obj or not isinstance(obj, dict) or 'args' not in obj: return {'ret': r0, 'log': self.log}
        res = dict(zip(ACTINFO_FIELDS, obj['args']))
        for m, a in obj.get('calls', []):
            v = a[0]
            if isinstance(v, tuple) and v[0] == 'string': v = v[1]
            elif isinstance(v, dict) and 'args' in v: v = v['args'][0]
            elif isinstance(v, (bytes, bytearray)): v = bytes(v)
            res[m] = v
        return res

def synthetic():
    ring = bytearray([10] * 1440)
    for m in range(600, 660): ring[m] = 60
    hist = [{'eqDistance': 6000, 'eqDistanceTarget': 8000, 'eqDistanceAverage': 7000, 'moderateMetMinutes': 100, 'vigorousMetMinutes': 20,
             'sedentaryTimeMinutes': 500, 'moderateTimeMinutes': 40, 'vigorousTimeMinutes': 5, 'sitAlerts': 1, 'targetReached': 1} for _ in range(7)]
    return {'activityDayTimeSeconds': 1756785600, 'activityDayTimeZone': 120, 'ringDayNumber': 100, 'readinessScore': 80,
            'restRecoveryModeInput': {'restPeriodStarUtcTimeSeconds': 0, 'restPeriodEndUtcTimeSeconds': 0, 'currentMidnightUtcTimeSeconds': 1756850400},
            'sitAlerts': 0, 'metCount': 1440, 'ringMet': ring, 'previousDayMet': bytearray([10] * 1440), 'stepCount': 8000, 'isCompletedDay': True,
            'distanceAverage': 8000, 'vigorousTimeAverage': 20, 'addActivityEventCount': 0, 'ppvAddedActivity': [],
            'activityHistorySize': 7, 'activityHistory': hist, 'sleepPeriodCount': 1,
            'sleepPeriods': [{'sleepPeriodId': 1, 'sleepDateUtcSeconds': 1756785600, 'bedtimeStartUtcSeconds': 1756785600 - 5 * 3600, 'bedtimeStartTimeZone': 120, 'bedtimeEndUtcSeconds': 1756785600 + 2 * 3600, 'bedtimeEndTimeZone': 120}]}

if __name__ == '__main__':
    e = JniEmu()
    res = e.calculate(synthetic())
    for k, v in res.items():
        if isinstance(v, (bytes, bytearray)): print(k, len(v), list(v[590:610]))
        else: print(k, v if not isinstance(v, str) else (len(v), v[:80]))
