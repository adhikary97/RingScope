package com.ouraring.oura.activity.realstep.calculation;

import androidx.fragment.app.w;
import cl0.h;
import com.ouraring.core.realm.assa.AssaDate;
import com.ouraring.core.realm.assa.query.b0;
import com.ouraring.core.realm.assa.query.c0;
import com.ouraring.core.realm.assa.query.o;
import com.ouraring.core.realm.model.dist.android.TimeseriesDbStepCount;
import io.realm.kotlin.query.Sort;
import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import kotlin.Pair;
import kotlin.collections.EmptyList;
import kotlin.coroutines.EmptyCoroutineContext;
import kotlin.coroutines.intrinsics.CoroutineSingletons;
import kotlin.coroutines.jvm.internal.ContinuationImpl;
import kotlin.jvm.internal.f;
import kotlinx.coroutines.reactive.j;
import kotlinx.coroutines.reactive.l;
import kotlinx.coroutines.rx3.i;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
public abstract class c {
    /* JADX WARN: Code duplicated, block: B:8:0x001a  */
    /* JADX WARN: Code restructure failed: missing block: B:35:0x020a, code lost:
    
        if (r0 == r10) goto L36;
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static final java.io.Serializable a(com.ouraring.pytorch.d r32, com.ouraring.core.realm.assa.query.o r33, long r34, long r36, long r38, long r40, kotlin.coroutines.jvm.internal.ContinuationImpl r42) {
        /*
            Method dump skipped, instruction units count: 922
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: com.ouraring.oura.activity.realstep.calculation.c.a(com.ouraring.pytorch.d, com.ouraring.core.realm.assa.query.o, long, long, long, long, kotlin.coroutines.jvm.internal.ContinuationImpl):java.io.Serializable");
    }

    /* JADX WARN: Code duplicated, block: B:7:0x0013  */
    public static final Object b(o oVar, long j8, AssaDate.Day day, ContinuationImpl continuationImpl) {
        StepCountCalculationExtKt$calculateRealStepsStartTime$1 stepCountCalculationExtKt$calculateRealStepsStartTime$1;
        if (continuationImpl instanceof StepCountCalculationExtKt$calculateRealStepsStartTime$1) {
            stepCountCalculationExtKt$calculateRealStepsStartTime$1 = (StepCountCalculationExtKt$calculateRealStepsStartTime$1) continuationImpl;
            int i11 = stepCountCalculationExtKt$calculateRealStepsStartTime$1.label;
            if ((i11 & Integer.MIN_VALUE) != 0) {
                stepCountCalculationExtKt$calculateRealStepsStartTime$1.label = i11 - Integer.MIN_VALUE;
            } else {
                stepCountCalculationExtKt$calculateRealStepsStartTime$1 = new StepCountCalculationExtKt$calculateRealStepsStartTime$1(continuationImpl);
            }
        } else {
            stepCountCalculationExtKt$calculateRealStepsStartTime$1 = new StepCountCalculationExtKt$calculateRealStepsStartTime$1(continuationImpl);
        }
        Object objB = stepCountCalculationExtKt$calculateRealStepsStartTime$1.result;
        CoroutineSingletons coroutineSingletons = CoroutineSingletons.COROUTINE_SUSPENDED;
        int i12 = stepCountCalculationExtKt$calculateRealStepsStartTime$1.label;
        if (i12 == 0) {
            kotlin.b.b(objB);
            f.l(oVar, "<this>");
            h hVar = oVar.y0().f44317a;
            Sort sort = Sort.DESCENDING;
            ql0.a aVarH = hVar.h(kotlin.jvm.internal.h.f96045a.b(TimeseriesDbStepCount.class), "TRUEPREDICATE", Arrays.copyOf(new Object[0], 0));
            ql0.a aVarJ = aVarH.o("timestamp", sort).J(1);
            if (aVarJ != null) {
                aVarH = aVarJ;
            }
            j jVarA = l.a(i.d(new com.ouraring.oura.activity.data.e(aVarH.asFlow(null), 12), EmptyCoroutineContext.f96038a).A(new b(0)));
            stepCountCalculationExtKt$calculateRealStepsStartTime$1.L$0 = null;
            stepCountCalculationExtKt$calculateRealStepsStartTime$1.L$1 = day;
            stepCountCalculationExtKt$calculateRealStepsStartTime$1.J$0 = j8;
            stepCountCalculationExtKt$calculateRealStepsStartTime$1.label = 1;
            objB = kotlinx.coroutines.flow.j.B(jVarA, stepCountCalculationExtKt$calculateRealStepsStartTime$1);
            if (objB == coroutineSingletons) {
                return coroutineSingletons;
            }
        } else {
            if (i12 != 1) {
                throw new IllegalStateException("call to 'resume' before 'invoke' with coroutine");
            }
            j8 = stepCountCalculationExtKt$calculateRealStepsStartTime$1.J$0;
            day = (AssaDate.Day) stepCountCalculationExtKt$calculateRealStepsStartTime$1.L$1;
            kotlin.b.b(objB);
        }
        Optional optional = (Optional) objB;
        Object l = new Long(com.ouraring.core.utils.o.j(day.getLocalDate()) - 1);
        f.l(optional, "<this>");
        if (optional.isPresent()) {
            l = optional.get();
        }
        long jLongValue = ((Number) l).longValue();
        LocalDateTime localDateTimeMinusDays = LocalDateTime.now().minusDays(j8);
        f.k(localDateTimeMinusDays, "minusDays(...)");
        long jF = com.ouraring.core.utils.date.i.F(localDateTimeMinusDays);
        if (jLongValue < jF) {
            jLongValue = jF;
        }
        return new Long(jLongValue);
    }

    /* JADX WARN: Code duplicated, block: B:31:0x0134  */
    /* JADX WARN: Code duplicated, block: B:7:0x001b  */
    public static final Serializable c(o oVar, long j8, long j11, long j12, long j13, ContinuationImpl continuationImpl) {
        StepCountCalculationExtKt$realStepsCalculationData$1 stepCountCalculationExtKt$realStepsCalculationData$1;
        long j14;
        long j15;
        long j16;
        Object obj;
        long j17;
        long j18;
        o oVar2;
        long j19;
        String str;
        List list;
        long j20;
        long j21;
        List list2;
        if (continuationImpl instanceof StepCountCalculationExtKt$realStepsCalculationData$1) {
            stepCountCalculationExtKt$realStepsCalculationData$1 = (StepCountCalculationExtKt$realStepsCalculationData$1) continuationImpl;
            int i11 = stepCountCalculationExtKt$realStepsCalculationData$1.label;
            if ((i11 & Integer.MIN_VALUE) != 0) {
                stepCountCalculationExtKt$realStepsCalculationData$1.label = i11 - Integer.MIN_VALUE;
            } else {
                stepCountCalculationExtKt$realStepsCalculationData$1 = new StepCountCalculationExtKt$realStepsCalculationData$1(continuationImpl);
            }
        } else {
            stepCountCalculationExtKt$realStepsCalculationData$1 = new StepCountCalculationExtKt$realStepsCalculationData$1(continuationImpl);
        }
        Object obj2 = stepCountCalculationExtKt$realStepsCalculationData$1.result;
        CoroutineSingletons coroutineSingletons = CoroutineSingletons.COROUTINE_SUSPENDED;
        int i12 = stepCountCalculationExtKt$realStepsCalculationData$1.label;
        if (i12 != 0) {
            if (i12 == 1) {
                long j22 = stepCountCalculationExtKt$realStepsCalculationData$1.J$5;
                long j23 = stepCountCalculationExtKt$realStepsCalculationData$1.J$4;
                long j24 = stepCountCalculationExtKt$realStepsCalculationData$1.J$3;
                j17 = stepCountCalculationExtKt$realStepsCalculationData$1.J$2;
                j18 = stepCountCalculationExtKt$realStepsCalculationData$1.J$1;
                j14 = stepCountCalculationExtKt$realStepsCalculationData$1.J$0;
                oVar2 = (o) stepCountCalculationExtKt$realStepsCalculationData$1.L$0;
                kotlin.b.b(obj2);
                obj = obj2;
                j16 = j23;
                j19 = j24;
                j15 = j22;
            } else {
                if (i12 != 2) {
                    throw new IllegalStateException("call to 'resume' before 'invoke' with coroutine");
                }
                j21 = stepCountCalculationExtKt$realStepsCalculationData$1.J$5;
                j20 = stepCountCalculationExtKt$realStepsCalculationData$1.J$1;
                list = (List) stepCountCalculationExtKt$realStepsCalculationData$1.L$1;
                kotlin.b.b(obj2);
                str = " records.";
            }
            list2 = (List) obj2;
            if (list2 == null) {
                list2 = EmptyList.f95994a;
            }
            int size = list2.size();
            StringBuilder sbP = androidx.compose.foundation.text.o.p(j21, "Motions query executed for range [", ", ");
            w.y(sbP, j20, "]. Found ", size);
            sbP.append(str);
            com.ouraring.oura.activity.realstep.b.a(sbP.toString());
            return new Pair(list, list2);
        }
        kotlin.b.b(obj2);
        if (j8 > j11) {
            EmptyList emptyList = EmptyList.f95994a;
            return new Pair(emptyList, emptyList);
        }
        long jF = j8 - bp0.a.f(j12);
        long jF2 = jF - bp0.a.f(j13);
        kotlinx.coroutines.flow.h hVarJ = com.ouraring.core.realm.assa.query.d.j(c0.b(oVar, jF, j11));
        stepCountCalculationExtKt$realStepsCalculationData$1.L$0 = oVar;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$0 = j8;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$1 = j11;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$2 = j12;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$3 = j13;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$4 = jF;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$5 = jF2;
        stepCountCalculationExtKt$realStepsCalculationData$1.label = 1;
        Object objC = kotlinx.coroutines.flow.j.C(hVarJ, stepCountCalculationExtKt$realStepsCalculationData$1);
        if (objC == coroutineSingletons) {
            return coroutineSingletons;
        }
        j14 = j8;
        j15 = jF2;
        j16 = jF;
        obj = objC;
        j17 = j12;
        j18 = j11;
        oVar2 = oVar;
        j19 = j13;
        List list3 = (List) obj;
        if (list3 == null) {
            list3 = EmptyList.f95994a;
        }
        List list4 = list3;
        int size2 = list4.size();
        StringBuilder sbP2 = androidx.compose.foundation.text.o.p(j16, "StepMotions query executed for range [", ", ");
        w.y(sbP2, j18, "]. Found ", size2);
        sbP2.append(" records.");
        com.ouraring.oura.activity.realstep.b.a(sbP2.toString());
        f.l(oVar2, "<this>");
        long j25 = j18;
        str = " records.";
        long j26 = j15;
        kotlinx.coroutines.flow.h hVarJ2 = com.ouraring.core.realm.assa.query.d.j(oVar2.t0(AssaDate.ALL.f43236a, new b0(j15, j25, 10)));
        stepCountCalculationExtKt$realStepsCalculationData$1.L$0 = null;
        stepCountCalculationExtKt$realStepsCalculationData$1.L$1 = list4;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$0 = j14;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$1 = j25;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$2 = j17;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$3 = j19;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$4 = j16;
        stepCountCalculationExtKt$realStepsCalculationData$1.J$5 = j26;
        stepCountCalculationExtKt$realStepsCalculationData$1.label = 2;
        Object objC2 = kotlinx.coroutines.flow.j.C(hVarJ2, stepCountCalculationExtKt$realStepsCalculationData$1);
        if (objC2 == coroutineSingletons) {
            return coroutineSingletons;
        }
        list = list4;
        j20 = j25;
        obj2 = objC2;
        j21 = j26;
        list2 = (List) obj2;
        if (list2 == null) {
            list2 = EmptyList.f95994a;
        }
        int size3 = list2.size();
        StringBuilder sbP3 = androidx.compose.foundation.text.o.p(j21, "Motions query executed for range [", ", ");
        w.y(sbP3, j20, "]. Found ", size3);
        sbP3.append(str);
        com.ouraring.oura.activity.realstep.b.a(sbP3.toString());
        return new Pair(list, list2);
    }
}
