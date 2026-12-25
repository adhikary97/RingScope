package com.ouraring.oura.activity.workout;

import com.ouraring.core.model.FeatureFlagManager;
import com.ouraring.core.realm.model.dist.android.DbWorkout;
import com.ouraring.ecorelibrary.EcoreEncoder;
import com.ouraring.ecorelibrary.EcoreWrapper;
import com.ouraring.oura.log.AppLogs$workoutSource;
import com.ouraring.oura.model.JzLog;
import java.time.LocalDateTime;
import java.util.UUID;
import kotlin.NoWhenBranchMatchedException;
import kotlin.jvm.functions.Function3;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
public abstract class o {
    public static final void a(go.a aVar, DbWorkout workout, boolean z5) {
        kotlin.jvm.internal.f.l(workout, "workout");
        LocalDateTime localDateTimeNow = LocalDateTime.now();
        kotlin.jvm.internal.f.k(localDateTimeNow, "now(...)");
        byte[] bArrEncodeDeleteManualActivity = EcoreEncoder.encodeDeleteManualActivity(com.ouraring.core.utils.date.i.O(localDateTimeNow), workout.getStartTime(), workout.getEndTime(), UUID.fromString(workout.getId()), workout.getSource().ordinal() + 1);
        kotlin.jvm.internal.f.k(bArrEncodeDeleteManualActivity, "encodeDeleteManualActivity(...)");
        int iProcessActivityEvent = EcoreWrapper.INSTANCE.processActivityEvent(bArrEncodeDeleteManualActivity);
        if (z5) {
            if (iProcessActivityEvent != 3 && iProcessActivityEvent != 2 && iProcessActivityEvent != 0) {
                throw new IllegalStateException(p.c.f(iProcessActivityEvent, "Failed to process workout event to ecore, result: ").toString());
            }
        } else if (iProcessActivityEvent != 0) {
            return;
        }
        if (aVar != null) {
            aVar.writeToActiveJzLog(bArrEncodeDeleteManualActivity);
        }
    }

    public static final void b(DbWorkout dbWorkout, boolean z5) {
        t60.a aVar = t60.a.f106440a;
        if (z5) {
            c(dbWorkout, new WorkoutRealmModelKt$logWorkoutSaved$1(3, aVar, t60.a.class, "workoutModified", "workoutModified(Ljava/lang/String;Ljava/lang/String;Lcom/ouraring/oura/log/AppLogs$workoutSource;)V", 0));
        } else {
            c(dbWorkout, new WorkoutRealmModelKt$logWorkoutSaved$2(3, aVar, t60.a.class, "workoutAdded", "workoutAdded(Ljava/lang/String;Ljava/lang/String;Lcom/ouraring/oura/log/AppLogs$workoutSource;)V", 0));
            yw.b.e(dbWorkout);
        }
    }

    public static final void c(DbWorkout dbWorkout, Function3 function3) {
        AppLogs$workoutSource appLogs$workoutSource;
        String activity = dbWorkout.getActivity();
        String label = dbWorkout.getLabel();
        if (label == null) {
            label = "";
        }
        switch (n.f49869a[dbWorkout.getSource().ordinal()]) {
            case 1:
            case 2:
            case 3:
                appLogs$workoutSource = AppLogs$workoutSource.manual;
                break;
            case 4:
                appLogs$workoutSource = AppLogs$workoutSource.healthKit;
                break;
            case 5:
                appLogs$workoutSource = AppLogs$workoutSource.googleFit;
                break;
            case 6:
                appLogs$workoutSource = AppLogs$workoutSource.labeling;
                break;
            case 7:
                appLogs$workoutSource = AppLogs$workoutSource.autodetected;
                break;
            case 8:
                appLogs$workoutSource = AppLogs$workoutSource.confirmed;
                break;
            case 9:
                appLogs$workoutSource = AppLogs$workoutSource.partner;
                break;
            case 10:
                appLogs$workoutSource = AppLogs$workoutSource.googleHealthConnect;
                break;
            default:
                throw new NoWhenBranchMatchedException();
        }
        function3.invoke(activity, label, appLogs$workoutSource);
    }

    public static final f d(com.ouraring.core.realm.assa.query.o assaQueryFactory, JzLog jzLog, FeatureFlagManager featureFlagManager) {
        kotlin.jvm.internal.f.l(assaQueryFactory, "assaQueryFactory");
        kotlin.jvm.internal.f.l(featureFlagManager, "featureFlagManager");
        return new f(new a(new m(jzLog, assaQueryFactory, featureFlagManager), featureFlagManager.getClientConfigFlow()));
    }
}
