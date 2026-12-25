package com.ouraring.oura.activity.realstep.calculation;

import com.ouraring.core.realm.events.DbRawEvent;
import com.ouraring.core.realm.events.m0;
import com.ouraring.core.realm.events.n;
import com.ouraring.ringeventparser.RingEventParserModel;
import java.io.Serializable;
import java.util.Iterator;
import java.util.List;
import kotlin.Pair;
import kotlin.collections.EmptyList;
import kotlin.collections.p;
import kotlin.coroutines.intrinsics.CoroutineSingletons;
import kotlin.coroutines.jvm.internal.ContinuationImpl;
import kotlin.jvm.internal.h;
import y.m;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
public abstract class e {
    /* JADX WARN: Code duplicated, block: B:26:0x00cf  */
    /* JADX WARN: Code duplicated, block: B:30:0x00e5  */
    /* JADX WARN: Code duplicated, block: B:35:0x00fb A[EDGE_INSN: B:35:0x00fb->B:33:0x00fb BREAK  A[LOOP:0: B:27:0x00de->B:36:?, LOOP_LABEL: LOOP:0: B:27:0x00de->B:36:?], SYNTHETIC] */
    /* JADX WARN: Code duplicated, block: B:7:0x0013  */
    public static final Serializable a(RingEventParserModel ringEventParserModel, com.ouraring.pytorch.d dVar, List list, List list2, ContinuationImpl continuationImpl) {
        StepMotionCalculationExtKt$calculateStepMotions$1 stepMotionCalculationExtKt$calculateStepMotions$1;
        List list3;
        List list4;
        Iterator it;
        Long l;
        if (continuationImpl instanceof StepMotionCalculationExtKt$calculateStepMotions$1) {
            stepMotionCalculationExtKt$calculateStepMotions$1 = (StepMotionCalculationExtKt$calculateStepMotions$1) continuationImpl;
            int i11 = stepMotionCalculationExtKt$calculateStepMotions$1.label;
            if ((i11 & Integer.MIN_VALUE) != 0) {
                stepMotionCalculationExtKt$calculateStepMotions$1.label = i11 - Integer.MIN_VALUE;
            } else {
                stepMotionCalculationExtKt$calculateStepMotions$1 = new StepMotionCalculationExtKt$calculateStepMotions$1(continuationImpl);
            }
        } else {
            stepMotionCalculationExtKt$calculateStepMotions$1 = new StepMotionCalculationExtKt$calculateStepMotions$1(continuationImpl);
        }
        Object objB = stepMotionCalculationExtKt$calculateStepMotions$1.result;
        CoroutineSingletons coroutineSingletons = CoroutineSingletons.COROUTINE_SUSPENDED;
        int i12 = stepMotionCalculationExtKt$calculateStepMotions$1.label;
        Long l3 = null;
        if (i12 == 0) {
            kotlin.b.b(objB);
            int size = list.size();
            int size2 = list2.size();
            String name = Thread.currentThread().getName();
            StringBuilder sbJ = m.j("Step motion decoder - start calculation, new events (", "), unprocessed events (", size, size2, "), ");
            sbJ.append(name);
            com.ouraring.oura.activity.realstep.b.a(sbJ.toString());
            stepMotionCalculationExtKt$calculateStepMotions$1.L$0 = ringEventParserModel;
            stepMotionCalculationExtKt$calculateStepMotions$1.L$1 = dVar;
            stepMotionCalculationExtKt$calculateStepMotions$1.L$2 = list;
            stepMotionCalculationExtKt$calculateStepMotions$1.L$3 = list2;
            stepMotionCalculationExtKt$calculateStepMotions$1.label = 1;
            objB = b(ringEventParserModel, dVar, list2, stepMotionCalculationExtKt$calculateStepMotions$1);
            if (objB != coroutineSingletons) {
            }
            return coroutineSingletons;
        }
        if (i12 == 1) {
            list2 = (List) stepMotionCalculationExtKt$calculateStepMotions$1.L$3;
            list = (List) stepMotionCalculationExtKt$calculateStepMotions$1.L$2;
            dVar = (com.ouraring.pytorch.d) stepMotionCalculationExtKt$calculateStepMotions$1.L$1;
            ringEventParserModel = (RingEventParserModel) stepMotionCalculationExtKt$calculateStepMotions$1.L$0;
            kotlin.b.b(objB);
        } else {
            if (i12 != 2) {
                throw new IllegalStateException("call to 'resume' before 'invoke' with coroutine");
            }
            list3 = (List) stepMotionCalculationExtKt$calculateStepMotions$1.L$4;
            list4 = (List) stepMotionCalculationExtKt$calculateStepMotions$1.L$3;
            list = (List) stepMotionCalculationExtKt$calculateStepMotions$1.L$2;
            kotlin.b.b(objB);
        }
        List listY0 = p.Y0(p.H0((List) objB, list3), new d(0));
        it = p.H0(list, list4).iterator();
        if (it.hasNext()) {
            l = new Long(((DbRawEvent) it.next()).getTimestamp());
            loop0: while (true) {
                l3 = l;
                do {
                    if (it.hasNext()) {
                        break loop0;
                    }
                    l = new Long(((DbRawEvent) it.next()).getTimestamp());
                } while (l3.compareTo(l) >= 0);
            }
        }
        return new Pair(listY0, l3);
        List list5 = (List) objB;
        stepMotionCalculationExtKt$calculateStepMotions$1.L$0 = null;
        stepMotionCalculationExtKt$calculateStepMotions$1.L$1 = null;
        stepMotionCalculationExtKt$calculateStepMotions$1.L$2 = list;
        stepMotionCalculationExtKt$calculateStepMotions$1.L$3 = list2;
        stepMotionCalculationExtKt$calculateStepMotions$1.L$4 = list5;
        stepMotionCalculationExtKt$calculateStepMotions$1.label = 2;
        Object objB2 = b(ringEventParserModel, dVar, list, stepMotionCalculationExtKt$calculateStepMotions$1);
        if (objB2 != coroutineSingletons) {
            objB = objB2;
            list3 = list5;
            list4 = list2;
            List listY1 = p.Y0(p.H0((List) objB, list3), new d(0));
            it = p.H0(list, list4).iterator();
            if (it.hasNext()) {
                l = new Long(((DbRawEvent) it.next()).getTimestamp());
                loop0: while (true) {
                    l3 = l;
                    do {
                        if (it.hasNext()) {
                            break loop0;
                            break loop0;
                        }
                        l = new Long(((DbRawEvent) it.next()).getTimestamp());
                    } while (l3.compareTo(l) >= 0);
                }
            }
            return new Pair(listY1, l3);
        }
        return coroutineSingletons;
    }

    /* JADX WARN: Code duplicated, block: B:7:0x0013  */
    /* JADX WARN: Code restructure failed: missing block: B:31:0x00ba, code lost:
    
        if (r12 == r1) goto L32;
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static final java.io.Serializable b(com.ouraring.ringeventparser.RingEventParserModel r9, com.ouraring.pytorch.d r10, java.util.List r11, kotlin.coroutines.jvm.internal.ContinuationImpl r12) {
        /*
            Method dump skipped, instruction units count: 332
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: com.ouraring.oura.activity.realstep.calculation.e.b(com.ouraring.ringeventparser.RingEventParserModel, com.ouraring.pytorch.d, java.util.List, kotlin.coroutines.jvm.internal.ContinuationImpl):java.io.Serializable");
    }

    /* JADX WARN: Code duplicated, block: B:7:0x0013  */
    public static final Object c(m0 m0Var, long j8, ContinuationImpl continuationImpl) {
        StepMotionCalculationExtKt$unprocessedRealStepEvents$1 stepMotionCalculationExtKt$unprocessedRealStepEvents$1;
        if (continuationImpl instanceof StepMotionCalculationExtKt$unprocessedRealStepEvents$1) {
            stepMotionCalculationExtKt$unprocessedRealStepEvents$1 = (StepMotionCalculationExtKt$unprocessedRealStepEvents$1) continuationImpl;
            int i11 = stepMotionCalculationExtKt$unprocessedRealStepEvents$1.label;
            if ((i11 & Integer.MIN_VALUE) != 0) {
                stepMotionCalculationExtKt$unprocessedRealStepEvents$1.label = i11 - Integer.MIN_VALUE;
            } else {
                stepMotionCalculationExtKt$unprocessedRealStepEvents$1 = new StepMotionCalculationExtKt$unprocessedRealStepEvents$1(continuationImpl);
            }
        } else {
            stepMotionCalculationExtKt$unprocessedRealStepEvents$1 = new StepMotionCalculationExtKt$unprocessedRealStepEvents$1(continuationImpl);
        }
        Object objA = stepMotionCalculationExtKt$unprocessedRealStepEvents$1.result;
        CoroutineSingletons coroutineSingletons = CoroutineSingletons.COROUTINE_SUSPENDED;
        int i12 = stepMotionCalculationExtKt$unprocessedRealStepEvents$1.label;
        if (i12 == 0) {
            kotlin.b.b(objA);
            stepMotionCalculationExtKt$unprocessedRealStepEvents$1.L$0 = m0Var;
            stepMotionCalculationExtKt$unprocessedRealStepEvents$1.J$0 = j8;
            stepMotionCalculationExtKt$unprocessedRealStepEvents$1.label = 1;
            objA = com.ouraring.oura.activity.realstep.a.f49293a.a(stepMotionCalculationExtKt$unprocessedRealStepEvents$1);
            if (objA != coroutineSingletons) {
            }
        }
        if (i12 != 1) {
            if (i12 != 2) {
                throw new IllegalStateException("call to 'resume' before 'invoke' with coroutine");
            }
            kotlin.b.b(objA);
            return objA;
        }
        j8 = stepMotionCalculationExtKt$unprocessedRealStepEvents$1.J$0;
        m0Var = (m0) stepMotionCalculationExtKt$unprocessedRealStepEvents$1.L$0;
        kotlin.b.b(objA);
        Long l = (Long) objA;
        if (l == null) {
            EmptyList emptyList = EmptyList.f95994a;
            com.ouraring.oura.activity.realstep.b.a("Latest processed real step event timestamp - load (no available)");
            return emptyList;
        }
        long jLongValue = l.longValue();
        com.ouraring.oura.activity.realstep.b.a("Latest processed real step event timestamp - load (" + jLongValue + ")");
        stepMotionCalculationExtKt$unprocessedRealStepEvents$1.L$0 = null;
        stepMotionCalculationExtKt$unprocessedRealStepEvents$1.J$0 = j8;
        stepMotionCalculationExtKt$unprocessedRealStepEvents$1.J$1 = jLongValue;
        stepMotionCalculationExtKt$unprocessedRealStepEvents$1.label = 2;
        Object objA2 = ((com.ouraring.core.realm.events.a) m0Var).h().f43734a.a(h.f96045a.b(DbRawEvent.class), new n(new Long(jLongValue), new Long(j8), com.ouraring.oura.activity.realstep.b.f49294a), stepMotionCalculationExtKt$unprocessedRealStepEvents$1);
        return objA2 == coroutineSingletons ? coroutineSingletons : objA2;
    }
}
