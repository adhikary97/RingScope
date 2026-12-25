package com.ouraring.oura.activity.data.workout;

import com.ouraring.core.realm.model.dist.android.DbWorkout;
import com.ouraring.ecorelibrary.EcoreEncoder;
import com.ouraring.ringeventparser.Ringeventparser;
import java.time.LocalDateTime;
import java.util.UUID;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
public abstract class j {
    public static final byte[] a(DbWorkout workout, ActivityType activityType) {
        kotlin.jvm.internal.f.l(workout, "workout");
        kotlin.jvm.internal.f.l(activityType, "activityType");
        LocalDateTime localDateTimeNow = LocalDateTime.now();
        kotlin.jvm.internal.f.k(localDateTimeNow, "now(...)");
        long jO = com.ouraring.core.utils.date.i.O(localDateTimeNow);
        long startTime = workout.getStartTime();
        long endTime = workout.getEndTime();
        UUID uuidFromString = UUID.fromString(workout.getId());
        int i11 = activityType.f48701a;
        int iOrdinal = workout.getIntensity().ordinal();
        int iOrdinal2 = workout.getSource().ordinal() + 1;
        String label = workout.getLabel();
        Double calories = workout.getCalories();
        byte[] bArrEncodeAddManualActivity = EcoreEncoder.encodeAddManualActivity(jO, startTime, endTime, uuidFromString, i11, iOrdinal, iOrdinal2, label, calories != null ? Integer.valueOf(hm0.b.h0(calories.doubleValue() * ((double) Ringeventparser.RingData.EVENTS_FIELD_NUMBER))) : null);
        kotlin.jvm.internal.f.k(bArrEncodeAddManualActivity, "encodeAddManualActivity(...)");
        return bArrEncodeAddManualActivity;
    }
}
