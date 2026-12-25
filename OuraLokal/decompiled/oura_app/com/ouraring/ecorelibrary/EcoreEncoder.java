package com.ouraring.ecorelibrary;

import android.text.TextUtils;
import com.ouraring.ourakit.operations.DFUBlockTransfer;
import com.ouraring.ourakit.operations.DFUStart;
import com.ouraring.ourakit.operations.SetNotification;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.UUID;
import kotlin.Triple;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
public abstract class EcoreEncoder {
    public static final int GENDER_FEMALE = 1;
    public static final int GENDER_MALE = 0;
    public static final int SOURCE_AUTO_DETECTED = 5;
    public static final int SOURCE_CONFIRMED = 6;
    public static final int SOURCE_GOOGLE_FIT = 3;
    public static final int SOURCE_LABEL = 4;
    public static final int SOURCE_MANUAL = 1;
    public static final int TYPE_NOTE = 0;
    public static final int UNIT_IMPERIAL = 1;
    public static final int UNIT_METRIC = 0;

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Retention(RetentionPolicy.SOURCE)
    public @interface Gender {
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Retention(RetentionPolicy.SOURCE)
    public @interface LinkedObjectType {
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Retention(RetentionPolicy.SOURCE)
    public @interface Source {
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Retention(RetentionPolicy.SOURCE)
    public @interface UnitSystem {
    }

    private static int bytesToBuffer(byte[] bArr, ByteBuffer byteBuffer, int i11) {
        for (byte b11 : bArr) {
            byteBuffer.put(i11, b11);
            i11++;
        }
        return i11;
    }

    public static byte[] encodeAddManualActivity(long j8, long j11, long j12, UUID uuid, int i11, int i12, int i13, String str, Integer num) {
        byte[] bytes = TextUtils.isEmpty(str) ? null : str.getBytes(StandardCharsets.UTF_8);
        int i14 = 48;
        int length = (bytes == null ? 0 : bytes.length + 3) + 48 + (num == null ? 0 : 7);
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(length).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 10);
        byteBufferOrder.putShort(2, (short) (length - 4));
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, j11);
        byteBufferOrder.putLong(20, j12);
        putManualActivitySource(byteBufferOrder, i13);
        byteBufferOrder.putLong(29, uuid.getMostSignificantBits());
        byteBufferOrder.putLong(37, uuid.getLeastSignificantBits());
        byteBufferOrder.putShort(45, (short) i11);
        if (i12 == 0) {
            byteBufferOrder.put(47, (byte) 64);
        } else if (i12 == 1) {
            byteBufferOrder.put(47, (byte) -128);
        } else if (i12 == 2) {
            byteBufferOrder.put(47, (byte) -64);
        }
        if (num != null) {
            byteBufferOrder.put(48, (byte) 1);
            byteBufferOrder.putShort(49, (short) 4);
            byteBufferOrder.putInt(51, num.intValue());
            i14 = 55;
        }
        if (bytes != null) {
            byteBufferOrder.put(i14, (byte) 0);
            byteBufferOrder.putShort(i14 + 1, (short) bytes.length);
            int i15 = i14 + 3;
            for (int i16 = 0; i16 < bytes.length; i16++) {
                byteBufferOrder.put(i15 + i16, bytes[i16]);
            }
        }
        return byteBufferOrder.array();
    }

    public static byte[] encodeAddNote(long j8, UUID uuid, UUID uuid2, String str, long j11, int i11, String str2) {
        byte[] bytes = str2.getBytes();
        int length = bytes.length;
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(length + 69).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 13);
        byteBufferOrder.putShort(2, (short) (length + 65));
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, uuid.getMostSignificantBits());
        byteBufferOrder.putLong(20, uuid.getLeastSignificantBits());
        byteBufferOrder.putLong(28, uuid2.getMostSignificantBits());
        byteBufferOrder.putLong(36, uuid2.getLeastSignificantBits());
        byte[] bytes2 = str.getBytes();
        for (int i12 = 0; i12 < 10; i12++) {
            byteBufferOrder.put(i12 + 44, bytes2[i12]);
        }
        byteBufferOrder.putLong(54, j11);
        byteBufferOrder.putInt(62, i11);
        byteBufferOrder.put(66, (byte) 0);
        byteBufferOrder.putShort(67, (short) 0);
        for (int i13 = 0; i13 < length; i13++) {
            byteBufferOrder.put(i13 + 69, bytes[i13]);
        }
        return byteBufferOrder.array();
    }

    public static byte[] encodeAddTag(long j8, int i11, int i12, UUID uuid) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(35).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 16);
        byteBufferOrder.putShort(2, (short) 31);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putInt(12, i11);
        byteBufferOrder.put(16, (byte) i12);
        byteBufferOrder.putShort(17, (short) 16);
        byteBufferOrder.putLong(19, uuid.getMostSignificantBits());
        byteBufferOrder.putLong(27, uuid.getLeastSignificantBits());
        return byteBufferOrder.array();
    }

    public static byte[] encodeAppInfo(long j8, int i11, String str, int i12, String str2, String str3) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(36).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, SetNotification.RESPONSE_TAG);
        byteBufferOrder.putShort(2, (short) 32);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.put(12, (byte) 1);
        byteBufferOrder.put(13, (byte) i11);
        putVersion(byteBufferOrder, EcoreEncoderExtKt.parseMajorMiddleMinorVersion(str), 14);
        byteBufferOrder.putInt(20, i12);
        putVersion(byteBufferOrder, EcoreEncoderExtKt.parseMajorMiddleMinorVersion(str2), 24);
        putVersion(byteBufferOrder, EcoreEncoderExtKt.parseMajorMiddleMinorVersion(str3), 30);
        return byteBufferOrder.array();
    }

    public static byte[] encodeBedtimeEvent(long j8, long j11, int i11, long j12, long j13) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, DFUStart.REQUEST_LENGTH);
        byteBufferOrder.putShort(2, (short) 40);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, j11);
        byteBufferOrder.putInt(20, i11);
        byteBufferOrder.putLong(24, j12);
        byteBufferOrder.putLong(32, j13);
        byteBufferOrder.putInt(40, 0);
        return byteBufferOrder.array();
    }

    public static byte[] encodeDeleteManualActivity(long j8, long j11, long j12, UUID uuid, int i11) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(45).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 11);
        byteBufferOrder.putShort(2, (short) 41);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, j11);
        byteBufferOrder.putLong(20, j12);
        putManualActivitySource(byteBufferOrder, i11);
        byteBufferOrder.putLong(29, uuid.getMostSignificantBits());
        byteBufferOrder.putLong(37, uuid.getLeastSignificantBits());
        return byteBufferOrder.array();
    }

    public static byte[] encodeDeviceInfo(long j8, int i11, String str, String str2, String str3, String str4, String str5) {
        int length = TextUtils.isEmpty(str) ? 27 : 27 + str.getBytes().length;
        if (!TextUtils.isEmpty(str2)) {
            length += str2.getBytes().length;
        }
        if (!TextUtils.isEmpty(str3)) {
            length += str3.getBytes().length;
        }
        if (!TextUtils.isEmpty(str4)) {
            length += str4.getBytes().length;
        }
        if (!TextUtils.isEmpty(str5)) {
            length += str5.getBytes().length;
        }
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(length).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 31);
        byteBufferOrder.putShort(2, (short) (length - 4));
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.put(12, (byte) 1);
        byteBufferOrder.putInt(13, i11);
        putStringAndLengthIfNotEmpty(str5, byteBufferOrder, putStringAndLengthIfNotEmpty(str4, byteBufferOrder, putStringAndLengthIfNotEmpty(str3, byteBufferOrder, putStringAndLengthIfNotEmpty(str2, byteBufferOrder, putStringAndLengthIfNotEmpty(str, byteBufferOrder, 17)))));
        return byteBufferOrder.array();
    }

    public static byte[] encodeNormalMode(long j8, boolean z5) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(13).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 33);
        byteBufferOrder.putShort(2, (short) 9);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.put(12, z5 ? (byte) 1 : (byte) 0);
        return byteBufferOrder.array();
    }

    public static byte[] encodeOnDemandDeleteSession(long j8, long j11, int i11) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(24).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 23);
        byteBufferOrder.putShort(2, (short) 20);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, j11);
        byteBufferOrder.putInt(20, i11);
        return byteBufferOrder.array();
    }

    public static byte[] encodeOnDemandMood(long j8, long j11, int i11, int i12) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(25).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 22);
        byteBufferOrder.putShort(2, (short) 21);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, j11);
        byteBufferOrder.putInt(20, i11);
        byteBufferOrder.put(24, (byte) i12);
        return byteBufferOrder.array();
    }

    public static byte[] encodeOnDemandType(long j8, long j11, int i11, int i12) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(25).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 21);
        byteBufferOrder.putShort(2, (short) 21);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, j11);
        byteBufferOrder.putInt(20, i11);
        byteBufferOrder.put(24, (byte) i12);
        return byteBufferOrder.array();
    }

    public static byte[] encodeQuestionnaire(long j8, String str, List<String> list) {
        Iterator<String> it = list.iterator();
        int length = 0;
        while (it.hasNext()) {
            length += it.next().getBytes().length;
        }
        int length2 = str.getBytes().length + 12 + length;
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(length2).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 20);
        byteBufferOrder.putShort(2, (short) (length2 - 4));
        byteBufferOrder.putLong(4, j8);
        int iBytesToBuffer = bytesToBuffer(str.getBytes(), byteBufferOrder, 12);
        Iterator<String> it2 = list.iterator();
        while (it2.hasNext()) {
            iBytesToBuffer = bytesToBuffer(it2.next().getBytes(), byteBufferOrder, iBytesToBuffer);
        }
        return byteBufferOrder.array();
    }

    public static byte[] encodeRemoveNote(long j8, UUID uuid) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(28).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 15);
        byteBufferOrder.putShort(2, (short) 24);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, uuid.getMostSignificantBits());
        byteBufferOrder.putLong(20, uuid.getLeastSignificantBits());
        return byteBufferOrder.array();
    }

    public static byte[] encodeRemoveTag(long j8, int i11, int i12, UUID uuid) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(35).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 17);
        byteBufferOrder.putShort(2, (short) 31);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putInt(12, i11);
        byteBufferOrder.put(16, (byte) i12);
        byteBufferOrder.putShort(17, (short) 16);
        byteBufferOrder.putLong(19, uuid.getMostSignificantBits());
        byteBufferOrder.putLong(27, uuid.getLeastSignificantBits());
        return byteBufferOrder.array();
    }

    public static byte[] encodeRestMode(long j8) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 32);
        byteBufferOrder.putShort(2, (short) 8);
        byteBufferOrder.putLong(4, j8);
        return byteBufferOrder.array();
    }

    public static byte[] encodeRingInfo(long j8, byte[] bArr, int i11, int i12, int i13, int i14, String str, String str2, String str3, String str4, String str5, String str6) {
        int length = TextUtils.isEmpty(str5) ? 50 : 50 + str5.getBytes().length;
        if (!TextUtils.isEmpty(str6)) {
            length += str6.getBytes().length;
        }
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(length).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 30);
        byteBufferOrder.putShort(2, (short) (length - 4));
        byteBufferOrder.putLong(4, j8);
        bytesToBuffer(bArr, byteBufferOrder, 12);
        byteBufferOrder.put(18, (byte) i11);
        byteBufferOrder.put(19, (byte) i12);
        byteBufferOrder.put(20, (byte) i13);
        byteBufferOrder.put(21, (byte) i14);
        putVersion(byteBufferOrder, EcoreEncoderExtKt.parseMajorMiddleMinorVersion(str), 22);
        putVersion(byteBufferOrder, EcoreEncoderExtKt.parseMajorMiddleMinorVersion(str2), 28);
        putVersion(byteBufferOrder, EcoreEncoderExtKt.parseMajorMiddleMinorVersion(str3), 34);
        putVersion(byteBufferOrder, EcoreEncoderExtKt.parseMajorMiddleMinorVersion(str4), 40);
        putStringAndLengthIfNotEmpty(str6, byteBufferOrder, putStringAndLengthIfNotEmpty(str5, byteBufferOrder, 46));
        return byteBufferOrder.array();
    }

    public static byte[] encodeUpdateNote(long j8, UUID uuid, long j11, int i11, String str) {
        byte[] bytes = str.getBytes();
        int length = bytes.length;
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(length + 40).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, (byte) 14);
        byteBufferOrder.putShort(2, (short) (length + 36));
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.putLong(12, uuid.getMostSignificantBits());
        byteBufferOrder.putLong(20, uuid.getLeastSignificantBits());
        byteBufferOrder.putLong(28, j11);
        byteBufferOrder.putInt(36, i11);
        for (int i12 = 0; i12 < length; i12++) {
            byteBufferOrder.put(i12 + 40, bytes[i12]);
        }
        return byteBufferOrder.array();
    }

    public static byte[] encodeUserInfo(long j8, int i11, int i12, int i13, int i14, long j11) {
        ByteBuffer byteBufferOrder = ByteBuffer.allocate(83).order(ByteOrder.LITTLE_ENDIAN);
        byteBufferOrder.put(0, (byte) -2);
        byteBufferOrder.put(1, DFUBlockTransfer.REQUEST_LENGTH);
        byteBufferOrder.putShort(2, (short) 10);
        byteBufferOrder.putLong(4, j8);
        byteBufferOrder.put(12, (byte) 0);
        byteBufferOrder.put(13, (byte) i11);
        byteBufferOrder.put(14, (byte) -2);
        byteBufferOrder.put(15, DFUBlockTransfer.REQUEST_LENGTH);
        byteBufferOrder.putShort(16, (short) 10);
        byteBufferOrder.putLong(18, j8);
        byteBufferOrder.put(26, (byte) 1);
        byteBufferOrder.put(27, (byte) i12);
        byteBufferOrder.put(28, (byte) -2);
        byteBufferOrder.put(29, DFUBlockTransfer.REQUEST_LENGTH);
        byteBufferOrder.putShort(30, (short) 17);
        byteBufferOrder.putLong(32, j8);
        byteBufferOrder.put(40, (byte) 2);
        byteBufferOrder.putLong(41, j11);
        byteBufferOrder.put(49, (byte) -2);
        byteBufferOrder.put(50, DFUBlockTransfer.REQUEST_LENGTH);
        byteBufferOrder.putShort(51, (short) 13);
        byteBufferOrder.putLong(53, j8);
        byteBufferOrder.put(61, (byte) 3);
        byteBufferOrder.putInt(62, i13);
        byteBufferOrder.put(66, (byte) -2);
        byteBufferOrder.put(67, DFUBlockTransfer.REQUEST_LENGTH);
        byteBufferOrder.putShort(68, (short) 13);
        byteBufferOrder.putLong(70, j8);
        byteBufferOrder.put(78, (byte) 4);
        byteBufferOrder.putInt(79, i14);
        return byteBufferOrder.array();
    }

    private static void putManualActivitySource(ByteBuffer byteBuffer, int i11) {
        if (i11 == 3) {
            byteBuffer.put(28, (byte) 3);
            return;
        }
        if (i11 == 4) {
            byteBuffer.put(28, (byte) 4);
            return;
        }
        if (i11 == 5) {
            byteBuffer.put(28, (byte) 5);
        } else if (i11 != 6) {
            byteBuffer.put(28, (byte) 1);
        } else {
            byteBuffer.put(28, (byte) 6);
        }
    }

    private static int putStringAndLengthIfNotEmpty(String str, ByteBuffer byteBuffer, int i11) {
        if (TextUtils.isEmpty(str)) {
            byteBuffer.putShort(i11, (short) 0);
            return i11 + 2;
        }
        byte[] bytes = str.getBytes();
        byteBuffer.putShort(i11, (short) bytes.length);
        return bytesToBuffer(bytes, byteBuffer, i11 + 2);
    }

    private static void putVersion(ByteBuffer byteBuffer, Triple<Integer, Integer, Integer> triple, int i11) {
        byteBuffer.putShort(i11, ((Integer) triple.getFirst()).shortValue());
        byteBuffer.putShort(i11 + 2, ((Integer) triple.getSecond()).shortValue());
        byteBuffer.putShort(i11 + 4, ((Integer) triple.getThird()).shortValue());
    }
}
