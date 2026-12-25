package com.ouraring.ringeventparser.data;

import com.ouraring.ringeventparser.Ringeventparser;
import java.util.Iterator;
import kotlin.Metadata;
import kotlin.jvm.internal.DefaultConstructorMarker;
import yl0.a;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes7.dex */
@Metadata(d1 = {"\u0000\u0012\n\u0002\u0018\u0002\n\u0002\u0010\u0010\n\u0000\n\u0002\u0010\b\n\u0002\bE\b\u0086\u0081\u0002\u0018\u0000 G2\b\u0012\u0004\u0012\u00020\u00000\u0001:\u0001GB\u0011\b\u0002\u0012\u0006\u0010\u0002\u001a\u00020\u0003¢\u0006\u0004\b\u0004\u0010\u0005R\u0011\u0010\u0002\u001a\u00020\u0003¢\u0006\b\n\u0000\u001a\u0004\b\u0006\u0010\u0007j\u0002\b\bj\u0002\b\tj\u0002\b\nj\u0002\b\u000bj\u0002\b\fj\u0002\b\rj\u0002\b\u000ej\u0002\b\u000fj\u0002\b\u0010j\u0002\b\u0011j\u0002\b\u0012j\u0002\b\u0013j\u0002\b\u0014j\u0002\b\u0015j\u0002\b\u0016j\u0002\b\u0017j\u0002\b\u0018j\u0002\b\u0019j\u0002\b\u001aj\u0002\b\u001bj\u0002\b\u001cj\u0002\b\u001dj\u0002\b\u001ej\u0002\b\u001fj\u0002\b j\u0002\b!j\u0002\b\"j\u0002\b#j\u0002\b$j\u0002\b%j\u0002\b&j\u0002\b'j\u0002\b(j\u0002\b)j\u0002\b*j\u0002\b+j\u0002\b,j\u0002\b-j\u0002\b.j\u0002\b/j\u0002\b0j\u0002\b1j\u0002\b2j\u0002\b3j\u0002\b4j\u0002\b5j\u0002\b6j\u0002\b7j\u0002\b8j\u0002\b9j\u0002\b:j\u0002\b;j\u0002\b<j\u0002\b=j\u0002\b>j\u0002\b?j\u0002\b@j\u0002\bAj\u0002\bBj\u0002\bCj\u0002\bDj\u0002\bEj\u0002\bF¨\u0006H"}, d2 = {"Lcom/ouraring/ringeventparser/data/RingEventType;", "", "tag", "", "<init>", "(Ljava/lang/String;II)V", "getTag", "()I", "API_RING_START_IND", "API_TIME_SYNC_IND", "API_DEBUG_EVENT_IND", "API_IBI_EVENT", "API_STATE_CHANGE_IND", "API_TEMP_EVENT", "API_MOTION_EVENT", "API_SLEEP_PERIOD_INFO", "API_SLEEP_SUMMARY_1", "API_PPG_AMPLITUDE_IND", "API_SLEEP_PHASE_INFO", "API_SLEEP_SUMMARY_2", "API_RING_SLEEP_FEATURE_INFO", "API_SLEEP_PHASE_DETAILS", "API_SLEEP_SUMMARY_3", "API_ACTIVITY_INFO", "API_ACTIVITY_SUMMARY_1", "API_ACTIVITY_SUMMARY_2", "API_WEAR_EVENT", "API_RECOVERY_SUMMARY", "API_SLEEP_HR", "API_ALERT_EVENT", "API_RING_SLEEP_FEATURE_INFO_2", "API_SLEEP_SUMMARY_4", "API_EDA_EVENT", "API_SLEEP_PHASE_DATA", "API_BLE_CONNECTION_IND", "API_USER_INFO", "API_HRV_EVENT", "API_SELFTEST_EVENT", "API_RAW_ACM_EVENT", "API_IBI_AND_AMPLITUDE_EVENT", "API_DEBUG_DATA", "API_ON_DEMAND_MEAS", "API_PPG_PEAK_EVENT", "API_RAW_PPG_EVENT", "API_ON_DEMAND_SESSION", "API_ON_DEMAND_MOTION", "API_RAW_PPG_SUMMARY", "API_RAW_PPG_DATA", "API_TEMP_PERIOD", "API_SLEEP_PERIOD_INFO_2", "API_MOTION_PERIOD", "API_FEATURE_SESSION", "API_MEAS_QUALITY_EVENT", "API_SPO2_IBI_AND_AMPLITUDE_EVENT", "API_SPO2_EVENT", "API_SPO2_SMOOTHED_EVENT", "API_GREEN_IBI_AND_AMP_EVENT", "API_SLEEP_ACM_PERIOD", "API_EHR_TRACE_EVENT", "API_EHR_ACM_INTENSITY_EVENT", "API_SLEEP_TEMP_EVENT", "API_BEDTIME_PERIOD", "API_SPO2_DC_EVENT", "API_SELFTEST_DATA_EVENT", "API_TAG_EVENT", "API_REAL_STEP_EVENT_FEATURE_ONE", "API_REAL_STEP_EVENT_FEATURE_TWO", "API_GREEN_IBI_QUALITY_EVENT", "API_CVA_RAW_PPG_DATA", "API_SCAN_START", "API_SCAN_END", "Companion", "ring-event-parser_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
public enum RingEventType {
    API_RING_START_IND(65),
    API_TIME_SYNC_IND(66),
    API_DEBUG_EVENT_IND(67),
    API_IBI_EVENT(68),
    API_STATE_CHANGE_IND(69),
    API_TEMP_EVENT(70),
    API_MOTION_EVENT(71),
    API_SLEEP_PERIOD_INFO(72),
    API_SLEEP_SUMMARY_1(73),
    API_PPG_AMPLITUDE_IND(74),
    API_SLEEP_PHASE_INFO(75),
    API_SLEEP_SUMMARY_2(76),
    API_RING_SLEEP_FEATURE_INFO(77),
    API_SLEEP_PHASE_DETAILS(78),
    API_SLEEP_SUMMARY_3(79),
    API_ACTIVITY_INFO(80),
    API_ACTIVITY_SUMMARY_1(81),
    API_ACTIVITY_SUMMARY_2(82),
    API_WEAR_EVENT(83),
    API_RECOVERY_SUMMARY(84),
    API_SLEEP_HR(85),
    API_ALERT_EVENT(86),
    API_RING_SLEEP_FEATURE_INFO_2(87),
    API_SLEEP_SUMMARY_4(88),
    API_EDA_EVENT(89),
    API_SLEEP_PHASE_DATA(90),
    API_BLE_CONNECTION_IND(91),
    API_USER_INFO(92),
    API_HRV_EVENT(93),
    API_SELFTEST_EVENT(94),
    API_RAW_ACM_EVENT(95),
    API_IBI_AND_AMPLITUDE_EVENT(96),
    API_DEBUG_DATA(97),
    API_ON_DEMAND_MEAS(98),
    API_PPG_PEAK_EVENT(99),
    API_RAW_PPG_EVENT(100),
    API_ON_DEMAND_SESSION(101),
    API_ON_DEMAND_MOTION(102),
    API_RAW_PPG_SUMMARY(103),
    API_RAW_PPG_DATA(104),
    API_TEMP_PERIOD(105),
    API_SLEEP_PERIOD_INFO_2(106),
    API_MOTION_PERIOD(107),
    API_FEATURE_SESSION(108),
    API_MEAS_QUALITY_EVENT(109),
    API_SPO2_IBI_AND_AMPLITUDE_EVENT(110),
    API_SPO2_EVENT(111),
    API_SPO2_SMOOTHED_EVENT(112),
    API_GREEN_IBI_AND_AMP_EVENT(113),
    API_SLEEP_ACM_PERIOD(114),
    API_EHR_TRACE_EVENT(115),
    API_EHR_ACM_INTENSITY_EVENT(116),
    API_SLEEP_TEMP_EVENT(Ringeventparser.SelftestDataEvent.SelftestDetailedId.ST_DET_ERROR_PMIC_FG_LSW_OFF_VALUE),
    API_BEDTIME_PERIOD(Ringeventparser.SelftestDataEvent.SelftestDetailedId.ST_DET_ERROR_CHARGING_CURRENT_HIGH_VALUE),
    API_SPO2_DC_EVENT(Ringeventparser.SelftestDataEvent.SelftestDetailedId.ST_DET_ERROR_CHARGING_CURRENT_LOW_VALUE),
    API_SELFTEST_DATA_EVENT(Ringeventparser.SelftestDataEvent.SelftestDetailedId.ST_DET_ERROR_IVMON_ADC_FAILURE_VALUE),
    API_TAG_EVENT(Ringeventparser.SelftestDataEvent.SelftestDetailedId.ST_DET_ERROR_IVMON_GAUGE_FAILURE_VALUE),
    API_REAL_STEP_EVENT_FEATURE_ONE(126),
    API_REAL_STEP_EVENT_FEATURE_TWO(127),
    API_GREEN_IBI_QUALITY_EVENT(128),
    API_CVA_RAW_PPG_DATA(129),
    API_SCAN_START(130),
    API_SCAN_END(131);

    private final int tag;
    private static final /* synthetic */ a $ENTRIES = kotlin.enums.a.a(values());

    /* JADX INFO: renamed from: Companion, reason: from kotlin metadata */
    public static final Companion INSTANCE = new Companion(null);

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u0000\u0018\n\u0002\u0018\u0002\n\u0002\u0010\u0000\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0000\n\u0002\u0010\b\n\u0000\b\u0086\u0003\u0018\u00002\u00020\u0001B\t\b\u0002¢\u0006\u0004\b\u0002\u0010\u0003J\u0010\u0010\u0004\u001a\u0004\u0018\u00010\u00052\u0006\u0010\u0006\u001a\u00020\u0007¨\u0006\b"}, d2 = {"Lcom/ouraring/ringeventparser/data/RingEventType$Companion;", "", "<init>", "()V", "getByTag", "Lcom/ouraring/ringeventparser/data/RingEventType;", "tag", "", "ring-event-parser_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public static final class Companion {
        public /* synthetic */ Companion(DefaultConstructorMarker defaultConstructorMarker) {
            this();
        }

        public final RingEventType getByTag(int tag) {
            Object next;
            Iterator<E> it = RingEventType.getEntries().iterator();
            while (it.hasNext()) {
                next = it.next();
                if (((RingEventType) next).getTag() == tag) {
                    return (RingEventType) next;
                }
            }
            next = null;
            return (RingEventType) next;
        }

        private Companion() {
        }
    }

    RingEventType(int i11) {
        this.tag = i11;
    }

    public static a getEntries() {
        return $ENTRIES;
    }

    public final int getTag() {
        return this.tag;
    }
}
