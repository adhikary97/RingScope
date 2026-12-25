package com.ouraring.ecorelibrary;

import a3.e;
import androidx.compose.foundation.pager.x;
import androidx.compose.foundation.text.o;
import bp0.a;
import com.ouraring.ecorelibrary.activity.ActivityInput;
import com.ouraring.ecorelibrary.baseline.Baseline;
import com.ouraring.ecorelibrary.baseline.BaselineItem;
import com.ouraring.ecorelibrary.daily.DailyOutput;
import com.ouraring.ecorelibrary.ibi.IbiAndAmplitudeEvent;
import com.ouraring.ecorelibrary.info.ActInfo;
import com.ouraring.ecorelibrary.info.DailyOutputInfo;
import com.ouraring.ecorelibrary.info.EcoreInfo;
import com.ouraring.ecorelibrary.info.HrHrvOutputInfo;
import com.ouraring.ecorelibrary.info.MeditationIbiSample;
import com.ouraring.ecorelibrary.info.MeditationInput;
import com.ouraring.ecorelibrary.info.MeditationOutput;
import com.ouraring.ecorelibrary.info.MeditationResult;
import com.ouraring.ecorelibrary.info.SleepInfo;
import com.ouraring.ecorelibrary.info.SpO2Drop;
import com.ouraring.ecorelibrary.parser.ParsedJzLogEvent;
import com.ouraring.ecorelibrary.readiness.ReadinessScoreHistoryInput;
import com.ouraring.ecorelibrary.readiness.ReadinessScoreOutput;
import com.ouraring.ecorelibrary.readiness.ReadinessScoreSleepInput;
import com.ouraring.ecorelibrary.restmode.RestModeInput;
import com.ouraring.ecorelibrary.restmode.RestModeState;
import com.ouraring.ecorelibrary.sleep.BreathingRateInput;
import com.ouraring.ecorelibrary.sleep.BreathingRateOutput;
import com.ouraring.ecorelibrary.sleep.SleepDebtInput;
import com.ouraring.ecorelibrary.sleep.SleepDebtOutput;
import com.ouraring.ecorelibrary.sleep.SleepPeriodInitInput;
import com.ouraring.ecorelibrary.sleep.SleepPeriodInput;
import com.ouraring.ecorelibrary.sleep.SleepRegularityInitInput;
import ir0.b;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import kotlin.Metadata;
import kotlin.Unit;
import kotlin.collections.EmptyList;
import kotlin.collections.p;
import kotlin.collections.q;
import kotlin.jvm.functions.Function0;
import kotlin.jvm.functions.Function1;
import kotlin.jvm.internal.f;
import kotlin.time.DurationUnit;
import kotlinx.coroutines.flow.j;
import kotlinx.coroutines.flow.k1;
import kotlinx.coroutines.flow.l1;
import kotlinx.coroutines.flow.w0;
import kotlinx.coroutines.flow.y0;
import timber.log.Timber;
import y.m;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
@Metadata(d1 = {"\u0000à\u0003\n\u0002\u0018\u0002\n\u0002\u0010\u0000\n\u0002\b\u0002\n\u0002\u0010\u0002\n\u0000\n\u0002\u0010\u0012\n\u0002\b\u0002\n\u0002\u0010\u000b\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0010\t\n\u0002\b\u0003\n\u0002\u0010\b\n\u0002\b\t\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0010\u0011\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u0005\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0012\n\u0002\u0018\u0002\n\u0002\b\u0010\n\u0002\u0010\u0007\n\u0002\b\b\n\u0002\u0018\u0002\n\u0002\b\b\n\u0002\u0010\u0016\n\u0000\n\u0002\u0010\u0015\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u0004\n\u0002\u0018\u0002\n\u0002\b\n\n\u0002\u0018\u0002\n\u0002\b\u0015\n\u0002\u0018\u0002\n\u0002\b\b\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0006\n\u0002\u0010 \n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0002\b\u0007\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u000b\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\r\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\b\t\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0004\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0010\u0005\n\u0002\b\u0005\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\b\u0015\n\u0002\u0010\n\n\u0002\b-\n\u0002\u0010\f\n\u0002\b\u0011\n\u0002\u0010\u0006\n\u0002\b\u001c\n\u0002\u0010\u0018\n\u0002\b\u0007\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u001e\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0002\b\b\n\u0002\u0010\u000e\n\u0002\b\f\bÆ\u0002\u0018\u00002\u00020\u0001:\bÇ\u0003È\u0003É\u0003Ê\u0003B\t\b\u0002¢\u0006\u0004\b\u0002\u0010\u0003J\r\u0010\u0005\u001a\u00020\u0004¢\u0006\u0004\b\u0005\u0010\u0003JA\u0010\u0010\u001a\u00020\u000f2\u0006\u0010\u0007\u001a\u00020\u00062\b\u0010\b\u001a\u0004\u0018\u00010\u00062\u0006\u0010\n\u001a\u00020\t2\b\u0010\u000b\u001a\u0004\u0018\u00010\u00062\u0006\u0010\r\u001a\u00020\f2\u0006\u0010\u000e\u001a\u00020\t¢\u0006\u0004\b\u0010\u0010\u0011J\r\u0010\u0012\u001a\u00020\u0004¢\u0006\u0004\b\u0012\u0010\u0003J5\u0010\u0019\u001a\u00020\u00042\u0006\u0010\u0014\u001a\u00020\u00132\u0006\u0010\u0015\u001a\u00020\u00132\u0006\u0010\u0016\u001a\u00020\u00132\u0006\u0010\u0017\u001a\u00020\u00132\u0006\u0010\u0018\u001a\u00020\u0013¢\u0006\u0004\b\u0019\u0010\u001aJ%\u0010\u001b\u001a\u00020\u00132\u0006\u0010\u0014\u001a\u00020\u00132\u0006\u0010\u0015\u001a\u00020\u00132\u0006\u0010\u0016\u001a\u00020\u0013¢\u0006\u0004\b\u001b\u0010\u001cJ\u001b\u0010\u001f\u001a\u00020\u00042\f\u0010\u001e\u001a\b\u0012\u0004\u0012\u00020\u00040\u001d¢\u0006\u0004\b\u001f\u0010 J/\u0010(\u001a\u0004\u0018\u00010'2\f\u0010#\u001a\b\u0012\u0004\u0012\u00020\"0!2\b\u0010%\u001a\u0004\u0018\u00010$2\u0006\u0010&\u001a\u00020\u000f¢\u0006\u0004\b(\u0010)J]\u0010(\u001a\u0004\u0018\u0001052\u0006\u0010&\u001a\u00020\u000f2\u0006\u0010*\u001a\u00020\u00132\u0006\u0010,\u001a\u00020+2\f\u0010-\u001a\b\u0012\u0004\u0012\u00020\"0!2\u0006\u0010%\u001a\u00020$2\u0006\u0010/\u001a\u00020.2\u0006\u00101\u001a\u0002002\u0006\u00103\u001a\u0002022\u0006\u00104\u001a\u00020\u0013¢\u0006\u0004\b(\u00106J\u001f\u0010:\u001a\u0004\u0018\u0001092\u0006\u00107\u001a\u00020\u00132\u0006\u00108\u001a\u00020\u000f¢\u0006\u0004\b:\u0010;J\u0015\u0010=\u001a\u00020\u00132\u0006\u0010<\u001a\u00020\u0006¢\u0006\u0004\b=\u0010>J\u0017\u0010B\u001a\u0004\u0018\u00010A2\u0006\u0010@\u001a\u00020?¢\u0006\u0004\bB\u0010CJ\r\u0010D\u001a\u00020\u0004¢\u0006\u0004\bD\u0010\u0003J\u000f\u0010E\u001a\u0004\u0018\u00010\u0006¢\u0006\u0004\bE\u0010FJ\r\u0010G\u001a\u00020\u0013¢\u0006\u0004\bG\u0010HJ\u0015\u0010J\u001a\u00020\u00132\u0006\u0010I\u001a\u00020\u0006¢\u0006\u0004\bJ\u0010>J\r\u0010K\u001a\u00020\u000f¢\u0006\u0004\bK\u0010LJ\u0015\u0010N\u001a\u00020\t2\u0006\u0010M\u001a\u00020\u0006¢\u0006\u0004\bN\u0010OJ\u0015\u0010Q\u001a\u00020\t2\u0006\u0010P\u001a\u00020\u0006¢\u0006\u0004\bQ\u0010OJ%\u0010U\u001a\u00020T2\u0006\u0010M\u001a\u00020\u00062\u0006\u0010R\u001a\u00020\u00132\u0006\u0010S\u001a\u00020\u000f¢\u0006\u0004\bU\u0010VJ\u0015\u0010X\u001a\u00020\u00132\u0006\u0010W\u001a\u00020\u0006¢\u0006\u0004\bX\u0010>J\u0015\u0010Z\u001a\u00020\u00132\u0006\u0010Y\u001a\u00020\u0006¢\u0006\u0004\bZ\u0010>J\u001d\u0010]\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u00132\u0006\u0010\\\u001a\u00020\u0013¢\u0006\u0004\b]\u0010^J\u0015\u0010_\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u0013¢\u0006\u0004\b_\u0010`J\u0015\u0010a\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u0013¢\u0006\u0004\ba\u0010`J\u0015\u0010b\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u0013¢\u0006\u0004\bb\u0010`J\r\u0010c\u001a\u00020\u0004¢\u0006\u0004\bc\u0010\u0003J\u001d\u0010g\u001a\u00020\u00132\u0006\u0010d\u001a\u00020\u00132\u0006\u0010f\u001a\u00020e¢\u0006\u0004\bg\u0010hJ \u0010i\u001a\u00020\u00042\u0006\u0010\u0014\u001a\u00020\u00132\u0006\u0010\u0016\u001a\u00020\u0013H\u0086 ¢\u0006\u0004\bi\u0010jJ\u001d\u0010m\u001a\u00020\t2\u0006\u0010k\u001a\u00020\u00132\u0006\u0010l\u001a\u00020\u0013¢\u0006\u0004\bm\u0010^J\u001b\u0010p\u001a\u00020\t2\f\u0010o\u001a\b\u0012\u0004\u0012\u00020n0!¢\u0006\u0004\bp\u0010qJW\u0010~\u001a\u0004\u0018\u00010}2\u0006\u0010r\u001a\u00020\u000f2\u0006\u0010s\u001a\u00020\u000f2\u0006\u0010t\u001a\u00020\u000f2\u0006\u0010u\u001a\u00020\u00132\u0006\u0010v\u001a\u00020\u00132\u0006\u0010x\u001a\u00020w2\u0006\u0010z\u001a\u00020y2\u0006\u0010{\u001a\u00020y2\u0006\u0010|\u001a\u00020\u0013¢\u0006\u0004\b~\u0010\u007fJ4\u0010\u0084\u0001\u001a\u0004\u0018\u00010\u00132\u0007\u0010\u0080\u0001\u001a\u00020\u00132\u0007\u0010\u0081\u0001\u001a\u00020\u00132\u000e\u0010\u0083\u0001\u001a\t\u0012\u0005\u0012\u00030\u0082\u00010!¢\u0006\u0006\b\u0084\u0001\u0010\u0085\u0001J=\u0010\u008b\u0001\u001a\u00020\u00132\u0007\u0010\u0086\u0001\u001a\u00020\u000f2\u0007\u0010\u0087\u0001\u001a\u00020\u000f2\u0007\u0010\u0088\u0001\u001a\u00020\u000f2\u0007\u0010\u0089\u0001\u001a\u00020\u000f2\u0007\u0010\u008a\u0001\u001a\u00020\u000f¢\u0006\u0006\b\u008b\u0001\u0010\u008c\u0001J\u001b\u0010\u008e\u0001\u001a\u0005\u0018\u00010\u008d\u00012\u0006\u00103\u001a\u000202¢\u0006\u0006\b\u008e\u0001\u0010\u008f\u0001J\u0018\u0010\u0090\u0001\u001a\u00020\u00132\u0006\u0010,\u001a\u00020+¢\u0006\u0006\b\u0090\u0001\u0010\u0091\u0001J\u009f\u0001\u0010¡\u0001\u001a\u00020+2\u0006\u0010,\u001a\u00020+2\u0007\u0010\u0092\u0001\u001a\u00020\u00132\u0007\u0010\u0093\u0001\u001a\u00020\u00132\u0007\u0010\u0094\u0001\u001a\u00020\u00132\u0007\u0010\u0095\u0001\u001a\u00020\u00132\u0007\u0010\u0096\u0001\u001a\u00020\u00132\u0007\u0010\u0097\u0001\u001a\u00020\u00132\u0007\u0010\u0098\u0001\u001a\u00020\u00132\u0007\u0010\u0099\u0001\u001a\u00020\u00132\u0007\u0010\u009a\u0001\u001a\u00020\u00132\u0007\u0010\u009b\u0001\u001a\u00020\u00132\u0007\u0010\u009c\u0001\u001a\u00020\u00132\u0007\u0010\u009d\u0001\u001a\u00020\u00132\u0007\u0010\u009e\u0001\u001a\u00020\u00132\u0007\u0010\u009f\u0001\u001a\u00020\u00132\u0007\u0010 \u0001\u001a\u00020\u0013¢\u0006\u0006\b¡\u0001\u0010¢\u0001J,\u0010¦\u0001\u001a\u00030£\u00012\b\u0010¤\u0001\u001a\u00030£\u00012\u0007\u0010¥\u0001\u001a\u00020\u00132\u0006\u0010*\u001a\u00020\u0013¢\u0006\u0006\b¦\u0001\u0010§\u0001J\u0010\u0010¨\u0001\u001a\u00020+¢\u0006\u0006\b¨\u0001\u0010©\u0001J\u0011\u0010ª\u0001\u001a\u00030£\u0001¢\u0006\u0006\bª\u0001\u0010«\u0001J \u0010®\u0001\u001a\u00020\t2\u000e\u0010\u00ad\u0001\u001a\t\u0012\u0005\u0012\u00030¬\u00010!¢\u0006\u0006\b®\u0001\u0010¯\u0001J`\u0010¾\u0001\u001a\u0005\u0018\u00010½\u00012\b\u0010±\u0001\u001a\u00030°\u00012\b\u0010³\u0001\u001a\u00030²\u00012\b\u0010µ\u0001\u001a\u00030´\u00012\b\u0010·\u0001\u001a\u00030¶\u00012\b\u0010¹\u0001\u001a\u00030¸\u00012\b\u0010»\u0001\u001a\u00030º\u00012\u0006\u00101\u001a\u0002002\u0007\u0010¼\u0001\u001a\u00020\u0013¢\u0006\u0006\b¾\u0001\u0010¿\u0001J\u001b\u0010Ã\u0001\u001a\u00030Â\u00012\b\u0010Á\u0001\u001a\u00030À\u0001¢\u0006\u0006\bÃ\u0001\u0010Ä\u0001Jv\u0010Ð\u0001\u001a\f\u0012\u0005\u0012\u00030Í\u0001\u0018\u00010É\u00012\u0007\u0010Å\u0001\u001a\u00020\u00062\u0007\u0010Æ\u0001\u001a\u00020w2\u0007\u0010Ç\u0001\u001a\u00020y2\u0007\u0010È\u0001\u001a\u00020w2\u000f\u0010Ë\u0001\u001a\n\u0012\u0005\u0012\u00030Ê\u00010É\u00012\u0007\u0010Ì\u0001\u001a\u00020\u00132\u0011\b\u0002\u0010Î\u0001\u001a\n\u0012\u0005\u0012\u00030Í\u00010É\u00012\t\b\u0002\u0010Ï\u0001\u001a\u00020\t¢\u0006\u0006\bÐ\u0001\u0010Ñ\u0001J\"\u0010Ó\u0001\u001a\u0004\u0018\u00010\u00132\u000e\u0010Ò\u0001\u001a\t\u0012\u0004\u0012\u00020\u00130É\u0001¢\u0006\u0006\bÓ\u0001\u0010Ô\u0001JE\u0010Ø\u0001\u001a\u0005\u0018\u00010×\u00012\b\u0010Ö\u0001\u001a\u00030Õ\u00012\u0006\u0010%\u001a\u00020$2\u0006\u0010,\u001a\u00020+2\u0006\u0010/\u001a\u00020.2\u0006\u00103\u001a\u0002022\u0006\u00104\u001a\u00020\u0013¢\u0006\u0006\bØ\u0001\u0010Ù\u0001J\u000f\u0010Ú\u0001\u001a\u00020\u0013¢\u0006\u0005\bÚ\u0001\u0010HJN\u0010á\u0001\u001a\u00020\u00132\u0007\u0010Û\u0001\u001a\u00020\u00132\u0007\u0010Ü\u0001\u001a\u00020\u00132\u0007\u0010Ý\u0001\u001a\u00020\u00132\u0006\u0010,\u001a\u00020+2\u0007\u0010Þ\u0001\u001a\u00020y2\u0007\u0010ß\u0001\u001a\u00020y2\u0007\u0010à\u0001\u001a\u00020\u0006¢\u0006\u0006\bá\u0001\u0010â\u0001J\u001d\u0010æ\u0001\u001a\u0005\u0018\u00010å\u00012\b\u0010ä\u0001\u001a\u00030ã\u0001¢\u0006\u0006\bæ\u0001\u0010ç\u0001J\u000f\u0010è\u0001\u001a\u00020\u0004¢\u0006\u0005\bè\u0001\u0010\u0003J+\u0010ì\u0001\u001a\u00020\u00132\u0007\u0010é\u0001\u001a\u00020\u00132\u0007\u0010ê\u0001\u001a\u00020e2\u0007\u0010ë\u0001\u001a\u00020\u0013¢\u0006\u0006\bì\u0001\u0010í\u0001JF\u0010ñ\u0001\u001a\u00020\u00132\u0007\u0010é\u0001\u001a\u00020\u00132\u0007\u0010ê\u0001\u001a\u00020e2\u0007\u0010î\u0001\u001a\u00020e2\u0007\u0010ë\u0001\u001a\u00020\u00132\u0007\u0010ï\u0001\u001a\u00020e2\u0007\u0010ð\u0001\u001a\u00020e¢\u0006\u0006\bñ\u0001\u0010ò\u0001J.\u0010ø\u0001\u001a\u0016\u0012\u0005\u0012\u00030ö\u00010õ\u0001j\n\u0012\u0005\u0012\u00030ö\u0001`÷\u00012\b\u0010ô\u0001\u001a\u00030ó\u0001¢\u0006\u0006\bø\u0001\u0010ù\u0001Jx\u0010\u0082\u0002\u001a\u0016\u0012\u0005\u0012\u00030\u0081\u00020õ\u0001j\n\u0012\u0005\u0012\u00030\u0081\u0002`÷\u00012\u0007\u0010ú\u0001\u001a\u00020\u00132\u0007\u0010û\u0001\u001a\u00020\u000f2\u0007\u0010ü\u0001\u001a\u00020\u000f2\u0007\u0010ý\u0001\u001a\u00020\u00132\u000e\u0010þ\u0001\u001a\t\u0012\u0004\u0012\u00020\u00130É\u00012\u000e\u0010ÿ\u0001\u001a\t\u0012\u0004\u0012\u00020\u00130É\u00012\u000e\u0010\u0080\u0002\u001a\t\u0012\u0004\u0012\u00020\u00130É\u0001¢\u0006\u0006\b\u0082\u0002\u0010\u0083\u0002J\u001b\u0010\u0087\u0002\u001a\u00030\u0086\u00022\b\u0010\u0085\u0002\u001a\u00030\u0084\u0002¢\u0006\u0006\b\u0087\u0002\u0010\u0088\u0002J#\u0010\u008c\u0002\u001a\u00030\u008b\u00022\u0007\u0010\u0089\u0002\u001a\u00020\u00132\u0007\u0010\u008a\u0002\u001a\u00020\u0013¢\u0006\u0006\b\u008c\u0002\u0010\u008d\u0002J%\u0010\u008c\u0002\u001a\u00030\u008b\u00022\b\u0010\u0089\u0002\u001a\u00030\u008e\u00022\b\u0010\u008a\u0002\u001a\u00030\u008e\u0002¢\u0006\u0006\b\u008c\u0002\u0010\u008f\u0002J\u0011\u0010\u0091\u0002\u001a\u00020\u0004H\u0000¢\u0006\u0005\b\u0090\u0002\u0010\u0003JD\u0010\u0099\u0002\u001a\u00020\u00042\u0007\u0010þ\u0001\u001a\u00020\u00132\u0007\u0010\u0092\u0002\u001a\u00020\u00132\u0007\u0010\u0093\u0002\u001a\u00020\u000f2\u0015\u0010\u0096\u0002\u001a\u0010\u0012\u0005\u0012\u00030\u0095\u0002\u0012\u0004\u0012\u00020\u00040\u0094\u0002H\u0000¢\u0006\u0006\b\u0097\u0002\u0010\u0098\u0002JW\u0010¡\u0002\u001a\n\u0012\u0005\u0012\u00030\u0095\u00020É\u00012\u0007\u0010\u009a\u0002\u001a\u00020w2\u0007\u0010\u009b\u0002\u001a\u00020y2\u0007\u0010\u009c\u0002\u001a\u00020y2\u0007\u0010\u009d\u0002\u001a\u00020w2\u0007\u0010\u009e\u0002\u001a\u00020y2\u0007\u0010\u009f\u0002\u001a\u00020w2\u0007\u0010 \u0002\u001a\u00020y¢\u0006\u0006\b¡\u0002\u0010¢\u0002J\u001c\u0010¤\u0002\u001a\u00020\u00132\u0007\u0010£\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0006\b¤\u0002\u0010¥\u0002J\u0012\u0010¦\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0005\b¦\u0002\u0010HJ\u0012\u0010§\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0005\b§\u0002\u0010HJ\u0012\u0010¨\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0005\b¨\u0002\u0010HJ\u0012\u0010©\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0005\b©\u0002\u0010HJ\u001e\u0010¬\u0002\u001a\u00030«\u00022\b\u0010ª\u0002\u001a\u00030\u008e\u0002H\u0086 ¢\u0006\u0006\b¬\u0002\u0010\u00ad\u0002J\u0012\u0010®\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0005\b®\u0002\u0010HJ%\u0010±\u0002\u001a\u00020\u00132\u0007\u0010¯\u0002\u001a\u00020\u00132\u0007\u0010°\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0006\b±\u0002\u0010²\u0002J$\u0010³\u0002\u001a\u0004\u0018\u0001092\u0006\u00107\u001a\u00020\u00132\u0006\u00108\u001a\u00020\u000fH\u0086 ¢\u0006\u0005\b³\u0002\u0010;J\u001b\u0010µ\u0002\u001a\u00020\u00132\u0007\u0010´\u0002\u001a\u00020\u0006H\u0086 ¢\u0006\u0005\bµ\u0002\u0010>J%\u0010¸\u0002\u001a\u00020\u00132\u0007\u0010¶\u0002\u001a\u00020\u00132\u0007\u0010·\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0006\b¸\u0002\u0010²\u0002J%\u0010»\u0002\u001a\u00020\u00132\u0007\u0010¹\u0002\u001a\u00020\u00132\u0007\u0010º\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0006\b»\u0002\u0010²\u0002J\u001c\u0010½\u0002\u001a\u00020\u00132\u0007\u0010¼\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0006\b½\u0002\u0010¥\u0002J\u001c\u0010¿\u0002\u001a\u00020\u00132\u0007\u0010¾\u0002\u001a\u00020\u0013H\u0086 ¢\u0006\u0006\b¿\u0002\u0010¥\u0002J=\u0010À\u0002\u001a\u00020\u000f2\u0006\u0010\u0007\u001a\u00020\u00062\b\u0010\b\u001a\u0004\u0018\u00010\u00062\u0006\u0010\u000b\u001a\u00020\u00062\u0006\u0010\n\u001a\u00020\t2\u0006\u0010\u000e\u001a\u00020\tH\u0082 ¢\u0006\u0006\bÀ\u0002\u0010Á\u0002J\u0012\u0010Â\u0002\u001a\u00020\u0004H\u0082 ¢\u0006\u0005\bÂ\u0002\u0010\u0003J:\u0010Ã\u0002\u001a\u00020\u00042\u0006\u0010\u0014\u001a\u00020\u00132\u0006\u0010\u0015\u001a\u00020\u00132\u0006\u0010\u0016\u001a\u00020\u00132\u0006\u0010\u0017\u001a\u00020\u00132\u0006\u0010\u0018\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bÃ\u0002\u0010\u001aJ*\u0010Ä\u0002\u001a\u00020\u00132\u0006\u0010\u0014\u001a\u00020\u00132\u0006\u0010\u0015\u001a\u00020\u00132\u0006\u0010\u0016\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bÄ\u0002\u0010\u001cJ.\u0010Å\u0002\u001a\u00020e2\u0007\u0010é\u0001\u001a\u00020e2\u0007\u0010ê\u0001\u001a\u00020e2\u0007\u0010ë\u0001\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\bÅ\u0002\u0010Æ\u0002JI\u0010Ç\u0002\u001a\u00020e2\u0007\u0010é\u0001\u001a\u00020e2\u0007\u0010ê\u0001\u001a\u00020e2\u0007\u0010ë\u0001\u001a\u00020\u00132\u0007\u0010ð\u0001\u001a\u00020e2\u0007\u0010î\u0001\u001a\u00020e2\u0007\u0010ï\u0001\u001a\u00020eH\u0082 ¢\u0006\u0006\bÇ\u0002\u0010È\u0002J\u0012\u0010É\u0002\u001a\u00020\u0004H\u0082 ¢\u0006\u0005\bÉ\u0002\u0010\u0003J\u0014\u0010Ê\u0002\u001a\u0004\u0018\u00010\u0006H\u0082 ¢\u0006\u0005\bÊ\u0002\u0010FJ\u0012\u0010Ë\u0002\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bË\u0002\u0010HJ$\u0010Í\u0002\u001a\u00020\u00132\u0006\u0010I\u001a\u00020\u00062\u0007\u0010Ì\u0002\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\bÍ\u0002\u0010Î\u0002J$\u0010Ð\u0002\u001a\u00020\t2\u0006\u0010M\u001a\u00020\u00062\u0007\u0010Ï\u0002\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\bÐ\u0002\u0010Ñ\u0002J\u001a\u0010Ò\u0002\u001a\u00020\t2\u0006\u0010P\u001a\u00020\u0006H\u0082 ¢\u0006\u0005\bÒ\u0002\u0010OJ\u0012\u0010Ó\u0002\u001a\u00020\u000fH\u0082 ¢\u0006\u0005\bÓ\u0002\u0010LJ4\u0010Ô\u0002\u001a\u00020T2\u0006\u0010M\u001a\u00020\u00062\u0007\u0010Ï\u0002\u001a\u00020\u00132\u0006\u0010R\u001a\u00020\u00132\u0006\u0010S\u001a\u00020\u000fH\u0082 ¢\u0006\u0006\bÔ\u0002\u0010Õ\u0002J\u001a\u0010Ö\u0002\u001a\u00020\u00132\u0006\u0010W\u001a\u00020\u0006H\u0082 ¢\u0006\u0005\bÖ\u0002\u0010>J\u001b\u0010Ø\u0002\u001a\u00020\u00132\u0007\u0010×\u0002\u001a\u00020\u0006H\u0082 ¢\u0006\u0005\bØ\u0002\u0010>J\u0014\u0010Ú\u0002\u001a\u00030Ù\u0002H\u0082 ¢\u0006\u0006\bÚ\u0002\u0010Û\u0002J\u0014\u0010Ü\u0002\u001a\u00030Ù\u0002H\u0082 ¢\u0006\u0006\bÜ\u0002\u0010Û\u0002J\u0014\u0010Ý\u0002\u001a\u00030Ù\u0002H\u0082 ¢\u0006\u0006\bÝ\u0002\u0010Û\u0002J\u0014\u0010Þ\u0002\u001a\u00030Ù\u0002H\u0082 ¢\u0006\u0006\bÞ\u0002\u0010Û\u0002J\"\u0010ß\u0002\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u00132\u0006\u0010\\\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bß\u0002\u0010^J\u001a\u0010à\u0002\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bà\u0002\u0010`J\u001a\u0010á\u0002\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bá\u0002\u0010`J\u001a\u0010â\u0002\u001a\u00020\t2\u0006\u0010[\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bâ\u0002\u0010`J\u0012\u0010ã\u0002\u001a\u00020\u0004H\u0082 ¢\u0006\u0005\bã\u0002\u0010\u0003J\u001e\u0010ä\u0002\u001a\u0005\u0018\u00010\u008d\u00012\u0006\u00103\u001a\u000202H\u0082 ¢\u0006\u0006\bä\u0002\u0010\u008f\u0001J4\u0010å\u0002\u001a\u0004\u0018\u00010'2\f\u0010#\u001a\b\u0012\u0004\u0012\u00020\"0!2\b\u0010%\u001a\u0004\u0018\u00010$2\u0006\u0010&\u001a\u00020\u000fH\u0082 ¢\u0006\u0005\bå\u0002\u0010)Je\u0010æ\u0002\u001a\u0004\u0018\u0001052\u0006\u0010&\u001a\u00020\u000f2\u0006\u0010*\u001a\u00020\u00132\f\u0010-\u001a\b\u0012\u0004\u0012\u00020\"0!2\b\u0010%\u001a\u0004\u0018\u00010$2\u0006\u0010,\u001a\u00020+2\u0006\u0010/\u001a\u00020.2\u0006\u00101\u001a\u0002002\u0006\u00103\u001a\u0002022\u0006\u00104\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\bæ\u0002\u0010ç\u0002J\"\u0010è\u0002\u001a\u00020\t2\u0006\u0010k\u001a\u00020\u00132\u0006\u0010l\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bè\u0002\u0010^J \u0010é\u0002\u001a\u00020\t2\f\u0010o\u001a\b\u0012\u0004\u0012\u00020n0!H\u0082 ¢\u0006\u0005\bé\u0002\u0010qJ\\\u0010ê\u0002\u001a\u0004\u0018\u00010}2\u0006\u0010r\u001a\u00020\u000f2\u0006\u0010s\u001a\u00020\u000f2\u0006\u0010t\u001a\u00020\u000f2\u0006\u0010u\u001a\u00020\u00132\u0006\u0010v\u001a\u00020\u00132\u0006\u0010x\u001a\u00020w2\u0006\u0010z\u001a\u00020y2\u0006\u0010{\u001a\u00020y2\u0006\u0010|\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\bê\u0002\u0010\u007fJ6\u0010ì\u0002\u001a\u00030ë\u00022\u0007\u0010\u0080\u0001\u001a\u00020\u00132\u0007\u0010\u0081\u0001\u001a\u00020\u00132\u000e\u0010\u0083\u0001\u001a\t\u0012\u0005\u0012\u00030\u0082\u00010!H\u0082 ¢\u0006\u0006\bì\u0002\u0010í\u0002J.\u0010î\u0002\u001a\u00020\u00042\u0007\u0010þ\u0001\u001a\u00020\u00132\u0007\u0010\u0092\u0002\u001a\u00020\u00132\u0007\u0010\u0093\u0002\u001a\u00020\u000fH\u0082 ¢\u0006\u0006\bî\u0002\u0010ï\u0002J\u0012\u0010ð\u0002\u001a\u00020\u0004H\u0082 ¢\u0006\u0005\bð\u0002\u0010\u0003J\"\u0010ñ\u0002\u001a\u00020\u00132\u0006\u0010d\u001a\u00020\u00132\u0006\u0010f\u001a\u00020eH\u0082 ¢\u0006\u0005\bñ\u0002\u0010hJ@\u0010ö\u0002\u001a\u00020\u00132\u0007\u0010ò\u0002\u001a\u00020\u00132\u0007\u0010ó\u0002\u001a\u00020\u00132\u0007\u0010ô\u0002\u001a\u00020\u00132\u0007\u0010õ\u0002\u001a\u00020\u00132\u0007\u0010 \u0001\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\bö\u0002\u0010÷\u0002J\u001b\u0010ø\u0002\u001a\u00020\u00132\u0006\u0010,\u001a\u00020+H\u0082 ¢\u0006\u0006\bø\u0002\u0010\u0091\u0001J¢\u0001\u0010ù\u0002\u001a\u00020+2\u0006\u0010,\u001a\u00020+2\u0007\u0010\u0092\u0001\u001a\u00020\u00132\u0007\u0010\u0093\u0001\u001a\u00020\u00132\u0007\u0010\u0094\u0001\u001a\u00020\u00132\u0007\u0010\u0095\u0001\u001a\u00020\u00132\u0007\u0010\u0096\u0001\u001a\u00020\u00132\u0007\u0010\u0097\u0001\u001a\u00020\u00132\u0007\u0010\u0098\u0001\u001a\u00020\u00132\u0007\u0010\u0099\u0001\u001a\u00020\u00132\u0007\u0010\u009a\u0001\u001a\u00020\u00132\u0007\u0010\u009b\u0001\u001a\u00020\u00132\u0007\u0010\u009c\u0001\u001a\u00020\u00132\u0007\u0010\u009d\u0001\u001a\u00020\u00132\u0007\u0010\u009e\u0001\u001a\u00020\u00132\u0007\u0010\u009f\u0001\u001a\u00020\u00132\u0007\u0010 \u0001\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\bù\u0002\u0010¢\u0001J0\u0010û\u0002\u001a\u00030£\u00012\b\u0010¤\u0001\u001a\u00030£\u00012\u0007\u0010\u0092\u0001\u001a\u00020\u00132\u0007\u0010ú\u0002\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\bû\u0002\u0010§\u0001J\u0013\u0010ü\u0002\u001a\u00020+H\u0082 ¢\u0006\u0006\bü\u0002\u0010©\u0001J\u0014\u0010ý\u0002\u001a\u00030£\u0001H\u0082 ¢\u0006\u0006\bý\u0002\u0010«\u0001J#\u0010þ\u0002\u001a\u00020\t2\u000e\u0010\u00ad\u0001\u001a\t\u0012\u0005\u0012\u00030¬\u00010!H\u0082 ¢\u0006\u0006\bþ\u0002\u0010¯\u0001J\u001c\u0010ÿ\u0002\u001a\u00020\u00132\u0007\u0010Ò\u0001\u001a\u00020yH\u0082 ¢\u0006\u0006\bÿ\u0002\u0010\u0080\u0003J]\u0010\u0081\u0003\u001a\u0005\u0018\u00010½\u00012\u0007\u0010³\u0001\u001a\u00020\u00062\u0007\u0010µ\u0001\u001a\u00020\u00062\u0007\u0010±\u0001\u001a\u00020\u00062\u0007\u0010·\u0001\u001a\u00020\u00062\u0007\u0010¹\u0001\u001a\u00020\u00062\u0007\u0010»\u0001\u001a\u00020\u00062\u0006\u00101\u001a\u0002002\u0007\u0010¼\u0001\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\b\u0081\u0003\u0010\u0082\u0003J\u001e\u0010\u0083\u0003\u001a\u00030Â\u00012\b\u0010Á\u0001\u001a\u00030À\u0001H\u0082 ¢\u0006\u0006\b\u0083\u0003\u0010Ä\u0001J\u0080\u0001\u0010\u008a\u0003\u001a\u000b\u0012\u0005\u0012\u00030Í\u0001\u0018\u00010!2\u0007\u0010Å\u0001\u001a\u00020\u00062\u0007\u0010Æ\u0001\u001a\u00020w2\u0007\u0010Ç\u0001\u001a\u00020y2\u0007\u0010È\u0001\u001a\u00020w2\u0007\u0010\u0084\u0003\u001a\u00020w2\u0007\u0010\u0085\u0003\u001a\u00020w2\u0007\u0010Ì\u0001\u001a\u00020\u00132\u0007\u0010\u0086\u0003\u001a\u00020w2\u0007\u0010\u0087\u0003\u001a\u00020w2\b\u0010\u0089\u0003\u001a\u00030\u0088\u00032\u0007\u0010Ï\u0001\u001a\u00020\tH\u0082 ¢\u0006\u0006\b\u008a\u0003\u0010\u008b\u0003JH\u0010\u008c\u0003\u001a\u0005\u0018\u00010×\u00012\b\u0010Ö\u0001\u001a\u00030Õ\u00012\u0006\u0010%\u001a\u00020$2\u0006\u0010,\u001a\u00020+2\u0006\u0010/\u001a\u00020.2\u0006\u00103\u001a\u0002022\u0006\u00104\u001a\u00020\u0013H\u0082 ¢\u0006\u0006\b\u008c\u0003\u0010Ù\u0001J\u0012\u0010\u008d\u0003\u001a\u00020\u0013H\u0082 ¢\u0006\u0005\b\u008d\u0003\u0010HJR\u0010\u008e\u0003\u001a\u00030\u008e\u00022\u0007\u0010Û\u0001\u001a\u00020\u00132\u0007\u0010Ü\u0001\u001a\u00020\u00132\u0007\u0010Ý\u0001\u001a\u00020\u00132\u0006\u0010,\u001a\u00020+2\u0007\u0010Þ\u0001\u001a\u00020y2\u0007\u0010ß\u0001\u001a\u00020y2\u0007\u0010à\u0001\u001a\u00020\u0006H\u0082 ¢\u0006\u0006\b\u008e\u0003\u0010\u008f\u0003J\u0014\u0010\u0091\u0003\u001a\u00030\u0090\u0003H\u0082 ¢\u0006\u0006\b\u0091\u0003\u0010\u0092\u0003J \u0010\u0093\u0003\u001a\u0005\u0018\u00010å\u00012\b\u0010ä\u0001\u001a\u00030ã\u0001H\u0082 ¢\u0006\u0006\b\u0093\u0003\u0010ç\u0001J\u001c\u0010\u0096\u0003\u001a\u00020\u00042\b\u0010\u0095\u0003\u001a\u00030\u0094\u0003H\u0002¢\u0006\u0006\b\u0096\u0003\u0010\u0097\u0003J\u001c\u0010\u0099\u0003\u001a\u00020\u00042\b\u0010\u0098\u0003\u001a\u00030\u0095\u0002H\u0002¢\u0006\u0006\b\u0099\u0003\u0010\u009a\u0003J1\u0010\u009b\u0003\u001a\u0016\u0012\u0005\u0012\u00030ö\u00010õ\u0001j\n\u0012\u0005\u0012\u00030ö\u0001`÷\u00012\b\u0010ô\u0001\u001a\u00030ó\u0001H\u0082 ¢\u0006\u0006\b\u009b\u0003\u0010ù\u0001Jf\u0010\u009c\u0003\u001a\u0016\u0012\u0005\u0012\u00030\u0081\u00020õ\u0001j\n\u0012\u0005\u0012\u00030\u0081\u0002`÷\u00012\u0007\u0010ú\u0001\u001a\u00020\u00132\u0007\u0010û\u0001\u001a\u00020\u000f2\u0007\u0010ü\u0001\u001a\u00020\u000f2\u0007\u0010ý\u0001\u001a\u00020\u00132\u0007\u0010þ\u0001\u001a\u00020y2\u0007\u0010ÿ\u0001\u001a\u00020y2\u0007\u0010\u0080\u0002\u001a\u00020yH\u0082 ¢\u0006\u0006\b\u009c\u0003\u0010\u009d\u0003J(\u0010\u009e\u0003\u001a\u00030\u008e\u00022\b\u0010\u0089\u0002\u001a\u00030\u008e\u00022\b\u0010\u008a\u0002\u001a\u00030\u008e\u0002H\u0082 ¢\u0006\u0006\b\u009e\u0003\u0010\u009f\u0003J\u001c\u0010 \u0003\u001a\u0004\u0018\u00010A2\u0006\u0010@\u001a\u00020?H\u0082 ¢\u0006\u0005\b \u0003\u0010CJR\u0010¡\u0003\u001a\u00020\u00042\u0007\u0010\u009a\u0002\u001a\u00020w2\u0007\u0010\u009b\u0002\u001a\u00020y2\u0007\u0010\u009c\u0002\u001a\u00020y2\u0007\u0010\u009d\u0002\u001a\u00020w2\u0007\u0010\u009e\u0002\u001a\u00020y2\u0007\u0010\u009f\u0002\u001a\u00020w2\u0007\u0010 \u0002\u001a\u00020yH\u0082 ¢\u0006\u0006\b¡\u0003\u0010¢\u0003JS\u0010©\u0003\u001a\u00030\u0086\u00022\u0007\u0010£\u0003\u001a\u00020\u000f2\u0007\u0010¤\u0003\u001a\u00020\u000f2\u0007\u0010¥\u0003\u001a\u00020\u00132\u0007\u0010¦\u0003\u001a\u00020w2\u0007\u0010\u009b\u0002\u001a\u00020y2\u0007\u0010§\u0003\u001a\u00020y2\u0007\u0010¨\u0003\u001a\u00020yH\u0082 ¢\u0006\u0006\b©\u0003\u0010ª\u0003R\u0017\u0010«\u0003\u001a\u00020\u00138\u0006X\u0086T¢\u0006\b\n\u0006\b«\u0003\u0010¬\u0003R\u0017\u0010\u00ad\u0003\u001a\u00020\u00138\u0006X\u0086T¢\u0006\b\n\u0006\b\u00ad\u0003\u0010¬\u0003R\u0017\u0010®\u0003\u001a\u00020\u00138\u0006X\u0086T¢\u0006\b\n\u0006\b®\u0003\u0010¬\u0003R\u0017\u0010¯\u0003\u001a\u00020\u00138\u0006X\u0086T¢\u0006\b\n\u0006\b¯\u0003\u0010¬\u0003R\u0017\u0010°\u0003\u001a\u00020\u00138\u0006X\u0086T¢\u0006\b\n\u0006\b°\u0003\u0010¬\u0003R\u0017\u0010±\u0003\u001a\u00020\u00018\u0002X\u0082\u0004¢\u0006\b\n\u0006\b±\u0003\u0010²\u0003R\u001e\u0010´\u0003\u001a\t\u0012\u0004\u0012\u00020\t0³\u00038\u0002X\u0082\u0004¢\u0006\b\n\u0006\b´\u0003\u0010µ\u0003R#\u0010·\u0003\u001a\t\u0012\u0004\u0012\u00020\t0¶\u00038\u0006¢\u0006\u0010\n\u0006\b·\u0003\u0010¸\u0003\u001a\u0006\b¹\u0003\u0010º\u0003R\u001b\u0010»\u0003\u001a\u0004\u0018\u00010\f8\u0002@\u0002X\u0082\u000e¢\u0006\b\n\u0006\b»\u0003\u0010¼\u0003R)\u0010½\u0003\u001a\u0012\u0012\u0005\u0012\u00030\u0095\u0002\u0012\u0004\u0012\u00020\u0004\u0018\u00010\u0094\u00028\u0002@\u0002X\u0082\u000e¢\u0006\b\n\u0006\b½\u0003\u0010¾\u0003R+\u0010À\u0003\u001a\u00030¿\u00032\u0007\u0010\\\u001a\u00030¿\u00038\u0006@BX\u0086\u000e¢\u0006\u0010\n\u0006\bÀ\u0003\u0010Á\u0003\u001a\u0006\bÂ\u0003\u0010Ã\u0003R\u0014\u0010Æ\u0003\u001a\u00020\t8F¢\u0006\b\u001a\u0006\bÄ\u0003\u0010Å\u0003¨\u0006Ë\u0003"}, d2 = {"Lcom/ouraring/ecorelibrary/EcoreWrapper;", "", "<init>", "()V", "", "initNativeLibrary", "", "macAddress", "persistentStateV1", "", "isPersistentStateV2", "activityTypes", "Lcom/ouraring/ecorelibrary/EcoreWrapper$Listener;", "listener", "statelessDebugRecordEnabled", "", "initialize", "([B[BZ[BLcom/ouraring/ecorelibrary/EcoreWrapper$Listener;Z)J", "close", "", "userAge", "userWeightInKg", "userGender", "targetType", "targetMultiplier", "setUserInfo", "(IIIII)V", "getBmr", "(III)I", "Lkotlin/Function0;", "block", "runSynchronized", "(Lkotlin/jvm/functions/Function0;)V", "", "Lcom/ouraring/ecorelibrary/sleep/SleepPeriodInput;", "sleepPeriodInput", "Lcom/ouraring/ecorelibrary/PreviousDayInput;", "previousDayInput", "sleepDayUtcSeconds", "Lcom/ouraring/ecorelibrary/daily/DailyOutput;", "calculateDailySleepReadiness", "([Lcom/ouraring/ecorelibrary/sleep/SleepPeriodInput;Lcom/ouraring/ecorelibrary/PreviousDayInput;J)Lcom/ouraring/ecorelibrary/daily/DailyOutput;", "dayNumber", "Lcom/ouraring/ecorelibrary/baseline/Baseline;", "baseline", "sleepPeriodsInput", "Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreHistoryInput;", "readinessScoreHistoryInput", "Lcom/ouraring/ecorelibrary/ChronotypeInput;", "chronotypeInput", "Lcom/ouraring/ecorelibrary/restmode/RestModeInput;", "restModeInput", "cycleDayType", "Lcom/ouraring/ecorelibrary/info/DailyOutputInfo;", "(JILcom/ouraring/ecorelibrary/baseline/Baseline;[Lcom/ouraring/ecorelibrary/sleep/SleepPeriodInput;Lcom/ouraring/ecorelibrary/PreviousDayInput;Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreHistoryInput;Lcom/ouraring/ecorelibrary/ChronotypeInput;Lcom/ouraring/ecorelibrary/restmode/RestModeInput;I)Lcom/ouraring/ecorelibrary/info/DailyOutputInfo;", "sleepPeriodId", "resolvedTimeUtc", "Lcom/ouraring/ecorelibrary/BedtimeEditLimitsInfo;", "bedtimeEditLimits", "(IJ)Lcom/ouraring/ecorelibrary/BedtimeEditLimitsInfo;", "encodeBedtimeEvent", "recalculateSleep", "([B)I", "Lcom/ouraring/ecorelibrary/sleep/SleepDebtInput;", "sleepDebtInput", "Lcom/ouraring/ecorelibrary/sleep/SleepDebtOutput;", "calculateSleepDebt", "(Lcom/ouraring/ecorelibrary/sleep/SleepDebtInput;)Lcom/ouraring/ecorelibrary/sleep/SleepDebtOutput;", "notifyFactoryResetFinished", "serializePersistentStateV1", "()[B", "serializePersistentStateV2", "()I", "persistentData", "deserializePersistentStateV2", "getLastRingTime", "()J", "ringEvents", "processEvents", "([B)Z", "ringData", "processRingData", "ringTime", "utcTime", "Lcom/ouraring/ecorelibrary/PostProcessEventsResult;", "postProcessEvents", "([BIJ)Lcom/ouraring/ecorelibrary/PostProcessEventsResult;", "activityEvent", "processActivityEvent", "restModeEvent", "processRestModeEvent", "featureType", "value", "setFeature", "(II)Z", "enableFeature", "(I)Z", "disableFeature", "isEnabled", "produceActInfo", "activityType", "", "multiplier", "getBaseActivityTarget", "(IF)I", "metSetUserInfo", "(II)V", "nightTimeAvgTemperature", "nightTimeAvgHr", "initRestorativeTime", "Lcom/ouraring/ecorelibrary/sleep/SleepRegularityInitInput;", "sleepRegularityInitInputs", "initSleepRegularity", "([Lcom/ouraring/ecorelibrary/sleep/SleepRegularityInitInput;)Z", "todayDateUtcSeconds", "lastPeriodDateUtcSeconds", "lastPredictionUtcSeconds", "cycleDurationDays", "cycleIrregularityDays", "", "dataCollectedDates", "", "hrAvg", "temperature", "prevPredictionType", "Lcom/ouraring/ecorelibrary/PeriodPredictionOutput;", "getPeriodPrediction", "(JJJII[J[I[II)Lcom/ouraring/ecorelibrary/PeriodPredictionOutput;", "totalSleepDurationSec", "validSpO2DurationSec", "Lcom/ouraring/ecorelibrary/info/SpO2Drop;", "dropArray", "calculateBdi", "(II[Lcom/ouraring/ecorelibrary/info/SpO2Drop;)Ljava/lang/Integer;", "inactiveTimeSec", "lightActivityTimeSec", "moderateActivityTimeSec", "highActivityTimeSec", "restingTimeSec", "calculateWearPercentage", "(JJJJJ)I", "Lcom/ouraring/ecorelibrary/restmode/RestModeState;", "calculateRestModeState", "(Lcom/ouraring/ecorelibrary/restmode/RestModeInput;)Lcom/ouraring/ecorelibrary/restmode/RestModeState;", "setBaseline", "(Lcom/ouraring/ecorelibrary/baseline/Baseline;)I", "day", "ringDay", "sleepScore", "timeInBedSec", "totalSleepSec", "lowestHr", "lowestHrTimeSec", "eqDistance", "vigorousTimeMin", "sedentaryTimeMin", "highestTemperatureCentideg", "rmssd", "lightTimeMin", "moderateTimeMin", "restingTimeMin", "calculateBaseline", "(Lcom/ouraring/ecorelibrary/baseline/Baseline;IIIIIIIIIIIIIII)Lcom/ouraring/ecorelibrary/baseline/Baseline;", "Lcom/ouraring/ecorelibrary/baseline/BaselineItem;", "temperatureBaseline", "temperatureCentiDegree", "calculateDigitalTemperatureBaseline", "(Lcom/ouraring/ecorelibrary/baseline/BaselineItem;II)Lcom/ouraring/ecorelibrary/baseline/BaselineItem;", "getBaseline", "()Lcom/ouraring/ecorelibrary/baseline/Baseline;", "getDefaultTemperatureBaseline", "()Lcom/ouraring/ecorelibrary/baseline/BaselineItem;", "Lcom/ouraring/ecorelibrary/sleep/SleepPeriodInitInput;", "sleepPeriods", "initSleepPeriods", "([Lcom/ouraring/ecorelibrary/sleep/SleepPeriodInitInput;)Z", "Lcom/ouraring/ecorelibrary/AppEvent$BedtimePeriod;", "bedtimePeriodAppEvent", "Lcom/ouraring/ecorelibrary/AppEvent$SleepPhasesV2;", "sleepPhasesAppEvent", "Lcom/ouraring/ecorelibrary/AppEvent$MotionSeconds;", "motionSecondsAppEvent", "Lcom/ouraring/ecorelibrary/AppEvent$LowBatteryAlert;", "lowBatteryAlertAppEvent", "Lcom/ouraring/ecorelibrary/AppEvent$SkinTemperatures;", "skinTemperaturesAppEvent", "Lcom/ouraring/ecorelibrary/AppEvent$HrHrv5MinAverages;", "hrHrv5MinAveragesAppEvent", "sleepDayOffset", "Lcom/ouraring/ecorelibrary/info/SleepInfo;", "calculateSleep", "(Lcom/ouraring/ecorelibrary/AppEvent$BedtimePeriod;Lcom/ouraring/ecorelibrary/AppEvent$SleepPhasesV2;Lcom/ouraring/ecorelibrary/AppEvent$MotionSeconds;Lcom/ouraring/ecorelibrary/AppEvent$LowBatteryAlert;Lcom/ouraring/ecorelibrary/AppEvent$SkinTemperatures;Lcom/ouraring/ecorelibrary/AppEvent$HrHrv5MinAverages;Lcom/ouraring/ecorelibrary/ChronotypeInput;I)Lcom/ouraring/ecorelibrary/info/SleepInfo;", "Lcom/ouraring/ecorelibrary/sleep/BreathingRateInput;", "breathingRateInput", "Lcom/ouraring/ecorelibrary/sleep/BreathingRateOutput;", "calculateBreathingRate", "(Lcom/ouraring/ecorelibrary/sleep/BreathingRateInput;)Lcom/ouraring/ecorelibrary/sleep/BreathingRateOutput;", "motionSeconds", "motionTimestampsMillis", "temperatureCentiDegrees", "temperatureTimestampsMillis", "", "Lcom/ouraring/ecorelibrary/EcoreWrapper$HrMeasurementPeriod;", "hrMeasurementPeriods", "averageTemperatureCentiDegrees", "Lcom/ouraring/ecorelibrary/EcoreWrapper$DetectedBedtime;", "previousBedtimes", "reportNapsImmediately", "detectBedtime", "([B[J[I[JLjava/util/List;ILjava/util/List;Z)Ljava/util/List;", "temperaturesCentiDegree", "calculateNightlyTemperature", "(Ljava/util/List;)Ljava/lang/Integer;", "Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreSleepInput;", "readinessScoreSleepInput", "Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreOutput;", "calculateReadiness", "(Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreSleepInput;Lcom/ouraring/ecorelibrary/PreviousDayInput;Lcom/ouraring/ecorelibrary/baseline/Baseline;Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreHistoryInput;Lcom/ouraring/ecorelibrary/restmode/RestModeInput;I)Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreOutput;", "latestStatefulCycleDayType", "highestTemperatureCentiDegrees", "temperatureDeviationCentiDegrees", "hrAverageTimes8", "temperatureDeviationsCentiDegreesHistory15Days", "hrAverageTimesHistory30days", "dayTypeHistory5Days", "calculateCycleDayType", "(IIILcom/ouraring/ecorelibrary/baseline/Baseline;[I[I[B)I", "Lcom/ouraring/ecorelibrary/activity/ActivityInput;", "activityInput", "Lcom/ouraring/ecorelibrary/info/ActInfo;", "calculateStatelessActivityScore", "(Lcom/ouraring/ecorelibrary/activity/ActivityInput;)Lcom/ouraring/ecorelibrary/info/ActInfo;", "retrieveEcoreVersion", "age", "weight", "gender", "vo2MaxAnthropometricEstimation", "(IFI)I", "height", "hr", "distance", "vo2MaxUkk6MinEstimation", "(IFFIFF)I", "Ljava/nio/ByteBuffer;", "jzLogBytes", "Ljava/util/ArrayList;", "Lcom/ouraring/ecorelibrary/parser/ParsedJzLogEvent;", "Lkotlin/collections/ArrayList;", "parseJzLog", "(Ljava/nio/ByteBuffer;)Ljava/util/ArrayList;", "averageNightTimeHrTimes100", "startTimeUtcMillis", "endTimeUtcMillis", "tzOffsetSeconds", "ibi", "validity", "quality", "Lcom/ouraring/ecorelibrary/info/HrHrvOutputInfo;", "statelessCalculateDHR", "(IJJILjava/util/List;Ljava/util/List;Ljava/util/List;)Ljava/util/ArrayList;", "Lcom/ouraring/ecorelibrary/info/MeditationInput;", "input", "Lcom/ouraring/ecorelibrary/info/MeditationOutput;", "calculateMeditation", "(Lcom/ouraring/ecorelibrary/info/MeditationInput;)Lcom/ouraring/ecorelibrary/info/MeditationOutput;", "eventTypeValue", "statusValue", "Lcom/ouraring/ecorelibrary/FeatureSessionResult;", "checkFeatureSession", "(II)Lcom/ouraring/ecorelibrary/FeatureSessionResult;", "", "(BB)Lcom/ouraring/ecorelibrary/FeatureSessionResult;", "initIbiCorrection$ecorelibrary_release", "initIbiCorrection", "amplitude", "timestamp", "Lkotlin/Function1;", "Lcom/ouraring/ecorelibrary/ibi/IbiAndAmplitudeEvent$Corrected;", "eventCorrectedListener", "correctIbi$ecorelibrary_release", "(IIJLkotlin/jvm/functions/Function1;)V", "correctIbi", "ibiTimestamps", "ibis", "amplitudes", "stateChangeTimestamps", "stateChangeStates", "wearTimestamps", "wearStates", "statelessCorrectIbiEvents", "([J[I[I[J[I[J[I)Ljava/util/List;", "met320", "metToClass", "(I)I", "met320LowerLimitForVigorous", "met320LowerLimitForModerate", "met320LowerLimitForLight", "met320LowerLimitForSedentary", "packedMetLevel", "", "unpackMetLevel", "(B)S", "getUserBmr", "targetWalking", "bmr", "getTargetCal", "(II)I", "nativeBedtimeEditLimits", "bedtimeEditEvent", "nativeRecalculateSleep", "inactiveTime", "inactiveAlerts", "getAvoidSitting", "exerciseFrequency", "exerciseAmount", "getDoExercise", "mets32", "nativeCalculateCalories", "met32", "nativeMetTimes32ToU8", "nativeInitialize", "([B[B[BZZ)J", "nativeClose", "nativeSetUserInfo", "nativeGetBmr", "calculateVo2MaxAnthropometric", "(FFI)F", "calculateVo2MaxUkk6Min", "(FFIFFF)F", "nativeNotifyFactoryResetFinished", "nativeSerializePersistentStateV1", "nativeSerializePersistentStateV2", "length", "nativeDeserializePersistentStateV2", "([BI)I", "ringEventsCount", "nativeProcessEvents", "([BI)Z", "nativeProcessRingData", "nativeGetLastRingTime", "nativePostProcessEvents", "([BIIJ)Lcom/ouraring/ecorelibrary/PostProcessEventsResult;", "nativeProcessActivityEvent", "event", "nativeProcessRestModeEvent", "", "nativeGetSleepPhaseDeepSymbol", "()C", "nativeGetSleepPhaseLightSymbol", "nativeGetSleepPhaseREMSymbol", "nativeGetSleepPhaseAwakeSymbol", "nativeSetFeature", "nativeEnableFeature", "nativeDisableFeature", "nativeIsEnabled", "nativeProduceActInfo", "getRestModeState", "nativeGetDailyOutputs", "nativeGetDailyOutputsStateless", "(JI[Lcom/ouraring/ecorelibrary/sleep/SleepPeriodInput;Lcom/ouraring/ecorelibrary/PreviousDayInput;Lcom/ouraring/ecorelibrary/baseline/Baseline;Lcom/ouraring/ecorelibrary/readiness/ReadinessScoreHistoryInput;Lcom/ouraring/ecorelibrary/ChronotypeInput;Lcom/ouraring/ecorelibrary/restmode/RestModeInput;I)Lcom/ouraring/ecorelibrary/info/DailyOutputInfo;", "nativeInitRestorativeTime", "nativeInitSleepRegularity", "nativeGetPeriodPrediction", "", "nativeCalculateBdi", "(II[Lcom/ouraring/ecorelibrary/info/SpO2Drop;)D", "nativeIbiCorrection", "(IIJ)V", "nativeInitIbiCorrection", "nativeGetBaseActivityTarget", "inactiveTimeMin", "lightActivityTimeMin", "moderateActivityTimeMin", "highActivityTimeMin", "nativeCalculateWearPercentage", "(IIIII)I", "nativeSetBaseline", "nativeCalculateBaseline", "temperatureCentideg", "nativeCalculateTemperatureBaseline", "nativeGetBaseline", "nativeGetDefaultTemperatureBaseline", "nativeSetPreviousSleepPeriods", "nativeCalculateNightlyTemperature", "([I)I", "nativeCalculateSleepScore", "([B[B[B[B[B[BLcom/ouraring/ecorelibrary/ChronotypeInput;I)Lcom/ouraring/ecorelibrary/info/SleepInfo;", "nativeCalculateBreathingRate", "hrMeasurementPeriodStarts", "hrMeasurementPeriodEnds", "previousBedtimeStarts", "previousBedtimeEnds", "", "previousBedtimeMajors", "nativeDetectBedtime", "([B[J[I[J[J[JI[J[J[ZZ)[Lcom/ouraring/ecorelibrary/EcoreWrapper$DetectedBedtime;", "nativeCalculateReadinessScore", "nativeLatestCycleDayType", "nativeCalculateCycleDayType", "(IIILcom/ouraring/ecorelibrary/baseline/Baseline;[I[I[B)B", "Lcom/ouraring/ecorelibrary/EcoreVersion;", "nativeGetEcoreVersion", "()Lcom/ouraring/ecorelibrary/EcoreVersion;", "nativeCalculateActivityScore", "Lcom/ouraring/ecorelibrary/info/EcoreInfo;", "ecoreInfo", "onEcoreInfoReceived", "(Lcom/ouraring/ecorelibrary/info/EcoreInfo;)V", "correctedEvent", "onIbiCorrectionReceived", "(Lcom/ouraring/ecorelibrary/ibi/IbiAndAmplitudeEvent$Corrected;)V", "nativeParseJzLog", "nativeStatelessCalculateDHR", "(IJJI[I[I[I)Ljava/util/ArrayList;", "nativeCheckFeatureSession", "(BB)B", "nativeCalculateSleepDebt", "nativeIbiCorrectionStateless", "([J[I[I[J[I[J[I)V", "sessionStartMs", "sessionEndMs", "timezoneMinutes", "timestamps", "validities", "qualities", "nativeCalculateMeditation", "(JJI[J[I[I[I)Lcom/ouraring/ecorelibrary/info/MeditationOutput;", "MET_CLASS_REST", "I", "MET_CLASS_SEDENTARY", "MET_CLASS_LIGHT", "MET_CLASS_MODERATE", "MET_CLASS_VIGOROUS", "lock", "Ljava/lang/Object;", "Lkotlinx/coroutines/flow/w0;", "_initializedFlow", "Lkotlinx/coroutines/flow/w0;", "Lkotlinx/coroutines/flow/k1;", "initializedFlow", "Lkotlinx/coroutines/flow/k1;", "getInitializedFlow", "()Lkotlinx/coroutines/flow/k1;", "ecoreListener", "Lcom/ouraring/ecorelibrary/EcoreWrapper$Listener;", "ibiAndAmpEventCorrectedListener", "Lkotlin/jvm/functions/Function1;", "", "ecoreVersion", "Ljava/lang/String;", "getEcoreVersion", "()Ljava/lang/String;", "getInitialized", "()Z", "initialized", "HrMeasurementPeriod", "DetectedBedtime", "Listener", "MetClass", "ecorelibrary_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
public final class EcoreWrapper {
    public static final int MET_CLASS_LIGHT = 2;
    public static final int MET_CLASS_MODERATE = 3;
    public static final int MET_CLASS_REST = 0;
    public static final int MET_CLASS_SEDENTARY = 1;
    public static final int MET_CLASS_VIGOROUS = 4;
    private static final w0 _initializedFlow;
    private static Listener ecoreListener;
    private static String ecoreVersion;
    private static Function1<? super IbiAndAmplitudeEvent.Corrected, Unit> ibiAndAmpEventCorrectedListener;
    private static final k1 initializedFlow;
    public static final EcoreWrapper INSTANCE = new EcoreWrapper();
    private static final Object lock = new Object();

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u0000&\n\u0002\u0018\u0002\n\u0002\u0010\u0000\n\u0000\n\u0002\u0010\t\n\u0002\b\u0002\n\u0002\u0010\u000b\n\u0002\b\u000e\n\u0002\u0010\b\n\u0000\n\u0002\u0010\u000e\n\u0000\b\u0086\b\u0018\u00002\u00020\u0001B\u001f\u0012\u0006\u0010\u0002\u001a\u00020\u0003\u0012\u0006\u0010\u0004\u001a\u00020\u0003\u0012\u0006\u0010\u0005\u001a\u00020\u0006¢\u0006\u0004\b\u0007\u0010\bJ\t\u0010\u000e\u001a\u00020\u0003HÆ\u0003J\t\u0010\u000f\u001a\u00020\u0003HÆ\u0003J\t\u0010\u0010\u001a\u00020\u0006HÆ\u0003J'\u0010\u0011\u001a\u00020\u00002\b\b\u0002\u0010\u0002\u001a\u00020\u00032\b\b\u0002\u0010\u0004\u001a\u00020\u00032\b\b\u0002\u0010\u0005\u001a\u00020\u0006HÆ\u0001J\u0013\u0010\u0012\u001a\u00020\u00062\b\u0010\u0013\u001a\u0004\u0018\u00010\u0001HÖ\u0003J\t\u0010\u0014\u001a\u00020\u0015HÖ\u0001J\t\u0010\u0016\u001a\u00020\u0017HÖ\u0001R\u0011\u0010\u0002\u001a\u00020\u0003¢\u0006\b\n\u0000\u001a\u0004\b\t\u0010\nR\u0011\u0010\u0004\u001a\u00020\u0003¢\u0006\b\n\u0000\u001a\u0004\b\u000b\u0010\nR\u0011\u0010\u0005\u001a\u00020\u0006¢\u0006\b\n\u0000\u001a\u0004\b\f\u0010\r¨\u0006\u0018"}, d2 = {"Lcom/ouraring/ecorelibrary/EcoreWrapper$DetectedBedtime;", "", "startMs", "", "endMs", "majorPeriod", "", "<init>", "(JJZ)V", "getStartMs", "()J", "getEndMs", "getMajorPeriod", "()Z", "component1", "component2", "component3", "copy", "equals", "other", "hashCode", "", "toString", "", "ecorelibrary_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public static final /* data */ class DetectedBedtime {
        private final long endMs;
        private final boolean majorPeriod;
        private final long startMs;

        public DetectedBedtime(long j8, long j11, boolean z5) {
            this.startMs = j8;
            this.endMs = j11;
            this.majorPeriod = z5;
        }

        public static /* synthetic */ DetectedBedtime copy$default(DetectedBedtime detectedBedtime, long j8, long j11, boolean z5, int i11, Object obj) {
            if ((i11 & 1) != 0) {
                j8 = detectedBedtime.startMs;
            }
            long j12 = j8;
            if ((i11 & 2) != 0) {
                j11 = detectedBedtime.endMs;
            }
            long j13 = j11;
            if ((i11 & 4) != 0) {
                z5 = detectedBedtime.majorPeriod;
            }
            return detectedBedtime.copy(j12, j13, z5);
        }

        /* JADX INFO: renamed from: component1, reason: from getter */
        public final long getStartMs() {
            return this.startMs;
        }

        /* JADX INFO: renamed from: component2, reason: from getter */
        public final long getEndMs() {
            return this.endMs;
        }

        /* JADX INFO: renamed from: component3, reason: from getter */
        public final boolean getMajorPeriod() {
            return this.majorPeriod;
        }

        public final DetectedBedtime copy(long startMs, long endMs, boolean majorPeriod) {
            return new DetectedBedtime(startMs, endMs, majorPeriod);
        }

        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof DetectedBedtime)) {
                return false;
            }
            DetectedBedtime detectedBedtime = (DetectedBedtime) other;
            return this.startMs == detectedBedtime.startMs && this.endMs == detectedBedtime.endMs && this.majorPeriod == detectedBedtime.majorPeriod;
        }

        public final long getEndMs() {
            return this.endMs;
        }

        public final boolean getMajorPeriod() {
            return this.majorPeriod;
        }

        public final long getStartMs() {
            return this.startMs;
        }

        public int hashCode() {
            return Boolean.hashCode(this.majorPeriod) + e.e(Long.hashCode(this.startMs) * 31, 31, this.endMs);
        }

        public String toString() {
            long j8 = this.startMs;
            long j11 = this.endMs;
            boolean z5 = this.majorPeriod;
            StringBuilder sbP = o.p(j8, "DetectedBedtime(startMs=", ", endMs=");
            sbP.append(j11);
            sbP.append(", majorPeriod=");
            sbP.append(z5);
            sbP.append(")");
            return sbP.toString();
        }
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u0000&\n\u0002\u0018\u0002\n\u0002\u0010\u0000\n\u0000\n\u0002\u0010\t\n\u0002\b\n\n\u0002\u0010\u000b\n\u0002\b\u0002\n\u0002\u0010\b\n\u0000\n\u0002\u0010\u000e\n\u0000\b\u0086\b\u0018\u00002\u00020\u0001B\u0017\u0012\u0006\u0010\u0002\u001a\u00020\u0003\u0012\u0006\u0010\u0004\u001a\u00020\u0003¢\u0006\u0004\b\u0005\u0010\u0006J\t\u0010\n\u001a\u00020\u0003HÆ\u0003J\t\u0010\u000b\u001a\u00020\u0003HÆ\u0003J\u001d\u0010\f\u001a\u00020\u00002\b\b\u0002\u0010\u0002\u001a\u00020\u00032\b\b\u0002\u0010\u0004\u001a\u00020\u0003HÆ\u0001J\u0013\u0010\r\u001a\u00020\u000e2\b\u0010\u000f\u001a\u0004\u0018\u00010\u0001HÖ\u0003J\t\u0010\u0010\u001a\u00020\u0011HÖ\u0001J\t\u0010\u0012\u001a\u00020\u0013HÖ\u0001R\u0011\u0010\u0002\u001a\u00020\u0003¢\u0006\b\n\u0000\u001a\u0004\b\u0007\u0010\bR\u0011\u0010\u0004\u001a\u00020\u0003¢\u0006\b\n\u0000\u001a\u0004\b\t\u0010\b¨\u0006\u0014"}, d2 = {"Lcom/ouraring/ecorelibrary/EcoreWrapper$HrMeasurementPeriod;", "", "startMs", "", "endMs", "<init>", "(JJ)V", "getStartMs", "()J", "getEndMs", "component1", "component2", "copy", "equals", "", "other", "hashCode", "", "toString", "", "ecorelibrary_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public static final /* data */ class HrMeasurementPeriod {
        private final long endMs;
        private final long startMs;

        public HrMeasurementPeriod(long j8, long j11) {
            this.startMs = j8;
            this.endMs = j11;
        }

        public static /* synthetic */ HrMeasurementPeriod copy$default(HrMeasurementPeriod hrMeasurementPeriod, long j8, long j11, int i11, Object obj) {
            if ((i11 & 1) != 0) {
                j8 = hrMeasurementPeriod.startMs;
            }
            if ((i11 & 2) != 0) {
                j11 = hrMeasurementPeriod.endMs;
            }
            return hrMeasurementPeriod.copy(j8, j11);
        }

        /* JADX INFO: renamed from: component1, reason: from getter */
        public final long getStartMs() {
            return this.startMs;
        }

        /* JADX INFO: renamed from: component2, reason: from getter */
        public final long getEndMs() {
            return this.endMs;
        }

        public final HrMeasurementPeriod copy(long startMs, long endMs) {
            return new HrMeasurementPeriod(startMs, endMs);
        }

        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof HrMeasurementPeriod)) {
                return false;
            }
            HrMeasurementPeriod hrMeasurementPeriod = (HrMeasurementPeriod) other;
            return this.startMs == hrMeasurementPeriod.startMs && this.endMs == hrMeasurementPeriod.endMs;
        }

        public final long getEndMs() {
            return this.endMs;
        }

        public final long getStartMs() {
            return this.startMs;
        }

        public int hashCode() {
            return Long.hashCode(this.endMs) + (Long.hashCode(this.startMs) * 31);
        }

        public String toString() {
            return e.n(this.endMs, ")", o.p(this.startMs, "HrMeasurementPeriod(startMs=", ", endMs="));
        }
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u0000\u0016\n\u0002\u0018\u0002\n\u0002\u0010\u0000\n\u0000\n\u0002\u0010\u0002\n\u0000\n\u0002\u0018\u0002\n\u0000\bæ\u0080\u0001\u0018\u00002\u00020\u0001J\u0010\u0010\u0002\u001a\u00020\u00032\u0006\u0010\u0004\u001a\u00020\u0005H&¨\u0006\u0006À\u0006\u0003"}, d2 = {"Lcom/ouraring/ecorelibrary/EcoreWrapper$Listener;", "", "onEcoreInfo", "", "info", "Lcom/ouraring/ecorelibrary/info/EcoreInfo;", "ecorelibrary_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public interface Listener {
        void onEcoreInfo(EcoreInfo info);
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Retention(RetentionPolicy.SOURCE)
    @Metadata(d1 = {"\u0000\n\n\u0002\u0018\u0002\n\u0002\u0010\u001b\n\u0000\b\u0087\u0002\u0018\u00002\u00020\u0001B\u0000¨\u0006\u0002"}, d2 = {"Lcom/ouraring/ecorelibrary/EcoreWrapper$MetClass;", "", "ecorelibrary_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public @interface MetClass {
    }

    static {
        l1 l1VarC = j.c(Boolean.FALSE);
        _initializedFlow = l1VarC;
        initializedFlow = new y0(l1VarC);
        ecoreVersion = "";
    }

    private EcoreWrapper() {
    }

    private final native float calculateVo2MaxAnthropometric(float age, float weight, int gender);

    private final native float calculateVo2MaxUkk6Min(float age, float weight, int gender, float distance, float height, float hr);

    private final native RestModeState getRestModeState(RestModeInput restModeInput);

    private final native ActInfo nativeCalculateActivityScore(ActivityInput activityInput);

    private final native Baseline nativeCalculateBaseline(Baseline baseline, int day, int ringDay, int sleepScore, int timeInBedSec, int totalSleepSec, int lowestHr, int lowestHrTimeSec, int eqDistance, int vigorousTimeMin, int sedentaryTimeMin, int highestTemperatureCentideg, int rmssd, int lightTimeMin, int moderateTimeMin, int restingTimeMin);

    private final native double nativeCalculateBdi(int totalSleepDurationSec, int validSpO2DurationSec, SpO2Drop[] dropArray);

    private final native BreathingRateOutput nativeCalculateBreathingRate(BreathingRateInput breathingRateInput);

    private final native byte nativeCalculateCycleDayType(int highestTemperatureCentiDegrees, int temperatureDeviationCentiDegrees, int hrAverageTimes8, Baseline baseline, int[] temperatureDeviationsCentiDegreesHistory15Days, int[] hrAverageTimesHistory30days, byte[] dayTypeHistory5Days);

    private final native MeditationOutput nativeCalculateMeditation(long sessionStartMs, long sessionEndMs, int timezoneMinutes, long[] timestamps, int[] ibis, int[] validities, int[] qualities);

    private final native int nativeCalculateNightlyTemperature(int[] temperaturesCentiDegree);

    private final native ReadinessScoreOutput nativeCalculateReadinessScore(ReadinessScoreSleepInput readinessScoreSleepInput, PreviousDayInput previousDayInput, Baseline baseline, ReadinessScoreHistoryInput readinessScoreHistoryInput, RestModeInput restModeInput, int cycleDayType);

    private final native SleepDebtOutput nativeCalculateSleepDebt(SleepDebtInput sleepDebtInput);

    private final native SleepInfo nativeCalculateSleepScore(byte[] sleepPhasesAppEvent, byte[] motionSecondsAppEvent, byte[] bedtimePeriodAppEvent, byte[] lowBatteryAlertAppEvent, byte[] skinTemperaturesAppEvent, byte[] hrHrv5MinAveragesAppEvent, ChronotypeInput chronotypeInput, int sleepDayOffset);

    private final native BaselineItem nativeCalculateTemperatureBaseline(BaselineItem temperatureBaseline, int day, int temperatureCentideg);

    private final native int nativeCalculateWearPercentage(int inactiveTimeMin, int lightActivityTimeMin, int moderateActivityTimeMin, int highActivityTimeMin, int restingTimeMin);

    private final native byte nativeCheckFeatureSession(byte eventTypeValue, byte statusValue);

    private final native void nativeClose();

    private final native int nativeDeserializePersistentStateV2(byte[] persistentData, int length);

    private final native DetectedBedtime[] nativeDetectBedtime(byte[] motionSeconds, long[] motionTimestampsMillis, int[] temperatureCentiDegrees, long[] temperatureTimestampsMillis, long[] hrMeasurementPeriodStarts, long[] hrMeasurementPeriodEnds, int averageTemperatureCentiDegrees, long[] previousBedtimeStarts, long[] previousBedtimeEnds, boolean[] previousBedtimeMajors, boolean reportNapsImmediately);

    private final native boolean nativeDisableFeature(int featureType);

    private final native boolean nativeEnableFeature(int featureType);

    private final native int nativeGetBaseActivityTarget(int activityType, float multiplier);

    private final native Baseline nativeGetBaseline();

    private final native int nativeGetBmr(int userAge, int userWeightInKg, int userGender);

    private final native DailyOutput nativeGetDailyOutputs(SleepPeriodInput[] sleepPeriodInput, PreviousDayInput previousDayInput, long sleepDayUtcSeconds);

    private final native DailyOutputInfo nativeGetDailyOutputsStateless(long sleepDayUtcSeconds, int dayNumber, SleepPeriodInput[] sleepPeriodsInput, PreviousDayInput previousDayInput, Baseline baseline, ReadinessScoreHistoryInput readinessScoreHistoryInput, ChronotypeInput chronotypeInput, RestModeInput restModeInput, int cycleDayType);

    private final native BaselineItem nativeGetDefaultTemperatureBaseline();

    private final native EcoreVersion nativeGetEcoreVersion();

    private final native long nativeGetLastRingTime();

    private final native PeriodPredictionOutput nativeGetPeriodPrediction(long todayDateUtcSeconds, long lastPeriodDateUtcSeconds, long lastPredictionUtcSeconds, int cycleDurationDays, int cycleIrregularityDays, long[] dataCollectedDates, int[] hrAvg, int[] temperature, int prevPredictionType);

    private final native char nativeGetSleepPhaseAwakeSymbol();

    private final native char nativeGetSleepPhaseDeepSymbol();

    private final native char nativeGetSleepPhaseLightSymbol();

    private final native char nativeGetSleepPhaseREMSymbol();

    private final native void nativeIbiCorrection(int ibi, int amplitude, long timestamp);

    private final native void nativeIbiCorrectionStateless(long[] ibiTimestamps, int[] ibis, int[] amplitudes, long[] stateChangeTimestamps, int[] stateChangeStates, long[] wearTimestamps, int[] wearStates);

    private final native void nativeInitIbiCorrection();

    private final native boolean nativeInitRestorativeTime(int nightTimeAvgTemperature, int nightTimeAvgHr);

    private final native boolean nativeInitSleepRegularity(SleepRegularityInitInput[] sleepRegularityInitInputs);

    private final native long nativeInitialize(byte[] macAddress, byte[] persistentStateV1, byte[] activityTypes, boolean isPersistentStateV2, boolean statelessDebugRecordEnabled);

    private final native boolean nativeIsEnabled(int featureType);

    private final native int nativeLatestCycleDayType();

    private final native void nativeNotifyFactoryResetFinished();

    private final native ArrayList<ParsedJzLogEvent> nativeParseJzLog(ByteBuffer jzLogBytes);

    private final native PostProcessEventsResult nativePostProcessEvents(byte[] ringEvents, int ringEventsCount, int ringTime, long utcTime);

    private final native int nativeProcessActivityEvent(byte[] activityEvent);

    private final native boolean nativeProcessEvents(byte[] ringEvents, int ringEventsCount);

    private final native int nativeProcessRestModeEvent(byte[] event);

    private final native boolean nativeProcessRingData(byte[] ringData);

    private final native void nativeProduceActInfo();

    private final native byte[] nativeSerializePersistentStateV1();

    private final native int nativeSerializePersistentStateV2();

    private final native int nativeSetBaseline(Baseline baseline);

    private final native boolean nativeSetFeature(int featureType, int value);

    private final native boolean nativeSetPreviousSleepPeriods(SleepPeriodInitInput[] sleepPeriods);

    private final native void nativeSetUserInfo(int userAge, int userWeightInKg, int userGender, int targetType, int targetMultiplier);

    private final native ArrayList<HrHrvOutputInfo> nativeStatelessCalculateDHR(int averageNightTimeHrTimes100, long startTimeUtcMillis, long endTimeUtcMillis, int tzOffsetSeconds, int[] ibi, int[] validity, int[] quality);

    private final void onEcoreInfoReceived(EcoreInfo ecoreInfo) {
        Listener listener = ecoreListener;
        if (listener != null) {
            listener.onEcoreInfo(ecoreInfo);
        }
    }

    private final void onIbiCorrectionReceived(IbiAndAmplitudeEvent.Corrected correctedEvent) {
        Function1<? super IbiAndAmplitudeEvent.Corrected, Unit> function1 = ibiAndAmpEventCorrectedListener;
        if (function1 != null) {
            function1.invoke(correctedEvent);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final Unit statelessCorrectIbiEvents$lambda$3$0(List list, IbiAndAmplitudeEvent.Corrected it) {
        f.l(it, "it");
        list.add(it);
        return Unit.INSTANCE;
    }

    public final BedtimeEditLimitsInfo bedtimeEditLimits(int sleepPeriodId, long resolvedTimeUtc) {
        BedtimeEditLimitsInfo bedtimeEditLimitsInfoNativeBedtimeEditLimits;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            bedtimeEditLimitsInfoNativeBedtimeEditLimits = ecoreWrapper.nativeBedtimeEditLimits(sleepPeriodId, resolvedTimeUtc);
        }
        return bedtimeEditLimitsInfoNativeBedtimeEditLimits;
    }

    public final Baseline calculateBaseline(Baseline baseline, int day, int ringDay, int sleepScore, int timeInBedSec, int totalSleepSec, int lowestHr, int lowestHrTimeSec, int eqDistance, int vigorousTimeMin, int sedentaryTimeMin, int highestTemperatureCentideg, int rmssd, int lightTimeMin, int moderateTimeMin, int restingTimeMin) {
        Baseline baselineNativeCalculateBaseline;
        f.l(baseline, "baseline");
        synchronized (lock) {
            baselineNativeCalculateBaseline = INSTANCE.nativeCalculateBaseline(baseline, day, ringDay, sleepScore, timeInBedSec, totalSleepSec, lowestHr, lowestHrTimeSec, eqDistance, vigorousTimeMin, sedentaryTimeMin, highestTemperatureCentideg, rmssd, lightTimeMin, moderateTimeMin, restingTimeMin);
        }
        return baselineNativeCalculateBaseline;
    }

    public final Integer calculateBdi(int totalSleepDurationSec, int validSpO2DurationSec, SpO2Drop[] dropArray) {
        Integer numValueOf;
        f.l(dropArray, "dropArray");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            double dNativeCalculateBdi = ecoreWrapper.nativeCalculateBdi(totalSleepDurationSec, validSpO2DurationSec, dropArray);
            numValueOf = Double.isNaN(dNativeCalculateBdi) ? null : Integer.valueOf((int) dNativeCalculateBdi);
        }
        return numValueOf;
    }

    public final BreathingRateOutput calculateBreathingRate(BreathingRateInput breathingRateInput) {
        BreathingRateOutput breathingRateOutputNativeCalculateBreathingRate;
        f.l(breathingRateInput, "breathingRateInput");
        synchronized (lock) {
            breathingRateOutputNativeCalculateBreathingRate = INSTANCE.nativeCalculateBreathingRate(breathingRateInput);
        }
        return breathingRateOutputNativeCalculateBreathingRate;
    }

    public final int calculateCycleDayType(int highestTemperatureCentiDegrees, int temperatureDeviationCentiDegrees, int hrAverageTimes8, Baseline baseline, int[] temperatureDeviationsCentiDegreesHistory15Days, int[] hrAverageTimesHistory30days, byte[] dayTypeHistory5Days) {
        byte bNativeCalculateCycleDayType;
        f.l(baseline, "baseline");
        f.l(temperatureDeviationsCentiDegreesHistory15Days, "temperatureDeviationsCentiDegreesHistory15Days");
        f.l(hrAverageTimesHistory30days, "hrAverageTimesHistory30days");
        f.l(dayTypeHistory5Days, "dayTypeHistory5Days");
        synchronized (lock) {
            bNativeCalculateCycleDayType = INSTANCE.nativeCalculateCycleDayType(highestTemperatureCentiDegrees, temperatureDeviationCentiDegrees, hrAverageTimes8, baseline, temperatureDeviationsCentiDegreesHistory15Days, hrAverageTimesHistory30days, dayTypeHistory5Days);
        }
        return bNativeCalculateCycleDayType;
    }

    public final DailyOutput calculateDailySleepReadiness(SleepPeriodInput[] sleepPeriodInput, PreviousDayInput previousDayInput, long sleepDayUtcSeconds) {
        DailyOutput dailyOutputNativeGetDailyOutputs;
        f.l(sleepPeriodInput, "sleepPeriodInput");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            dailyOutputNativeGetDailyOutputs = ecoreWrapper.nativeGetDailyOutputs(sleepPeriodInput, previousDayInput, sleepDayUtcSeconds);
        }
        return dailyOutputNativeGetDailyOutputs;
    }

    public final BaselineItem calculateDigitalTemperatureBaseline(BaselineItem temperatureBaseline, int temperatureCentiDegree, int dayNumber) {
        BaselineItem baselineItemNativeCalculateTemperatureBaseline;
        f.l(temperatureBaseline, "temperatureBaseline");
        synchronized (lock) {
            baselineItemNativeCalculateTemperatureBaseline = INSTANCE.nativeCalculateTemperatureBaseline(temperatureBaseline, dayNumber, temperatureCentiDegree);
        }
        return baselineItemNativeCalculateTemperatureBaseline;
    }

    public final MeditationOutput calculateMeditation(MeditationInput input) {
        MeditationOutput meditationOutput;
        f.l(input, "input");
        if (input.getIbiSamples().isEmpty()) {
            return new MeditationOutput(MeditationResult.EMPTY_INPUT, EmptyList.f95994a);
        }
        synchronized (lock) {
            try {
                List<MeditationIbiSample> ibiSamples = input.getIbiSamples();
                ArrayList arrayList = new ArrayList(q.D(ibiSamples, 10));
                Iterator<T> it = ibiSamples.iterator();
                while (it.hasNext()) {
                    arrayList.add(Long.valueOf(((MeditationIbiSample) it.next()).getTimestampMs()));
                }
                long[] jArrL1 = p.l1(arrayList);
                List<MeditationIbiSample> ibiSamples2 = input.getIbiSamples();
                ArrayList arrayList2 = new ArrayList(q.D(ibiSamples2, 10));
                Iterator<T> it2 = ibiSamples2.iterator();
                while (it2.hasNext()) {
                    arrayList2.add(Integer.valueOf(((MeditationIbiSample) it2.next()).getIbiValueMs()));
                }
                int[] iArrJ1 = p.j1(arrayList2);
                List<MeditationIbiSample> ibiSamples3 = input.getIbiSamples();
                ArrayList arrayList3 = new ArrayList(q.D(ibiSamples3, 10));
                Iterator<T> it3 = ibiSamples3.iterator();
                while (it3.hasNext()) {
                    arrayList3.add(Integer.valueOf(((MeditationIbiSample) it3.next()).getValidity()));
                }
                int[] iArrJ2 = p.j1(arrayList3);
                List<MeditationIbiSample> ibiSamples4 = input.getIbiSamples();
                ArrayList arrayList4 = new ArrayList(q.D(ibiSamples4, 10));
                Iterator<T> it4 = ibiSamples4.iterator();
                while (it4.hasNext()) {
                    arrayList4.add(Integer.valueOf(((MeditationIbiSample) it4.next()).getQuality()));
                }
                try {
                    meditationOutput = INSTANCE.nativeCalculateMeditation(input.getSessionStartMs(), input.getSessionEndMs(), input.getTimezoneMinutes(), jArrL1, iArrJ1, iArrJ2, p.j1(arrayList4));
                } catch (Exception e6) {
                    Timber.f107120a.f(e6, "Native meditation calculation failed", new Object[0]);
                    meditationOutput = new MeditationOutput(MeditationResult.FAILURE, EmptyList.f95994a);
                }
            } catch (Throwable th) {
                throw th;
            }
        }
        return meditationOutput;
    }

    public final Integer calculateNightlyTemperature(List<Integer> temperaturesCentiDegree) {
        Integer num;
        f.l(temperaturesCentiDegree, "temperaturesCentiDegree");
        if (temperaturesCentiDegree.isEmpty()) {
            return null;
        }
        synchronized (lock) {
            Integer numValueOf = Integer.valueOf(INSTANCE.nativeCalculateNightlyTemperature(p.j1(temperaturesCentiDegree)));
            num = numValueOf.intValue() > 0 ? numValueOf : null;
        }
        return num;
    }

    public final ReadinessScoreOutput calculateReadiness(ReadinessScoreSleepInput readinessScoreSleepInput, PreviousDayInput previousDayInput, Baseline baseline, ReadinessScoreHistoryInput readinessScoreHistoryInput, RestModeInput restModeInput, int cycleDayType) {
        ReadinessScoreOutput readinessScoreOutputNativeCalculateReadinessScore;
        f.l(readinessScoreSleepInput, "readinessScoreSleepInput");
        f.l(previousDayInput, "previousDayInput");
        f.l(baseline, "baseline");
        f.l(readinessScoreHistoryInput, "readinessScoreHistoryInput");
        f.l(restModeInput, "restModeInput");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            readinessScoreOutputNativeCalculateReadinessScore = ecoreWrapper.nativeCalculateReadinessScore(readinessScoreSleepInput, previousDayInput, baseline, readinessScoreHistoryInput, restModeInput, cycleDayType);
        }
        return readinessScoreOutputNativeCalculateReadinessScore;
    }

    public final RestModeState calculateRestModeState(RestModeInput restModeInput) {
        RestModeState restModeState;
        f.l(restModeInput, "restModeInput");
        synchronized (lock) {
            restModeState = INSTANCE.getRestModeState(restModeInput);
        }
        return restModeState;
    }

    public final SleepInfo calculateSleep(AppEvent.BedtimePeriod bedtimePeriodAppEvent, AppEvent.SleepPhasesV2 sleepPhasesAppEvent, AppEvent.MotionSeconds motionSecondsAppEvent, AppEvent.LowBatteryAlert lowBatteryAlertAppEvent, AppEvent.SkinTemperatures skinTemperaturesAppEvent, AppEvent.HrHrv5MinAverages hrHrv5MinAveragesAppEvent, ChronotypeInput chronotypeInput, int sleepDayOffset) {
        SleepInfo sleepInfoNativeCalculateSleepScore;
        f.l(bedtimePeriodAppEvent, "bedtimePeriodAppEvent");
        f.l(sleepPhasesAppEvent, "sleepPhasesAppEvent");
        f.l(motionSecondsAppEvent, "motionSecondsAppEvent");
        f.l(lowBatteryAlertAppEvent, "lowBatteryAlertAppEvent");
        f.l(skinTemperaturesAppEvent, "skinTemperaturesAppEvent");
        f.l(hrHrv5MinAveragesAppEvent, "hrHrv5MinAveragesAppEvent");
        f.l(chronotypeInput, "chronotypeInput");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            sleepInfoNativeCalculateSleepScore = ecoreWrapper.nativeCalculateSleepScore(AppEvent.encode$default(sleepPhasesAppEvent, 0L, 1, null), AppEvent.encode$default(motionSecondsAppEvent, 0L, 1, null), AppEvent.encode$default(bedtimePeriodAppEvent, 0L, 1, null), AppEvent.encode$default(lowBatteryAlertAppEvent, 0L, 1, null), AppEvent.encode$default(skinTemperaturesAppEvent, 0L, 1, null), AppEvent.encode$default(hrHrv5MinAveragesAppEvent, 0L, 1, null), chronotypeInput, sleepDayOffset);
        }
        return sleepInfoNativeCalculateSleepScore;
    }

    public final SleepDebtOutput calculateSleepDebt(SleepDebtInput sleepDebtInput) {
        SleepDebtOutput sleepDebtOutputNativeCalculateSleepDebt;
        f.l(sleepDebtInput, "sleepDebtInput");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            sleepDebtOutputNativeCalculateSleepDebt = ecoreWrapper.nativeCalculateSleepDebt(sleepDebtInput);
        }
        return sleepDebtOutputNativeCalculateSleepDebt;
    }

    public final ActInfo calculateStatelessActivityScore(ActivityInput activityInput) {
        ActInfo actInfoNativeCalculateActivityScore;
        f.l(activityInput, "activityInput");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            actInfoNativeCalculateActivityScore = ecoreWrapper.nativeCalculateActivityScore(activityInput);
        }
        return actInfoNativeCalculateActivityScore;
    }

    public final int calculateWearPercentage(long inactiveTimeSec, long lightActivityTimeSec, long moderateActivityTimeSec, long highActivityTimeSec, long restingTimeSec) {
        int iNativeCalculateWearPercentage;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            int i11 = a.f35860d;
            DurationUnit durationUnit = DurationUnit.SECONDS;
            long jS = bp0.e.s(inactiveTimeSec, durationUnit);
            DurationUnit durationUnit2 = DurationUnit.MINUTES;
            iNativeCalculateWearPercentage = ecoreWrapper.nativeCalculateWearPercentage((int) a.v(jS, durationUnit2), (int) a.v(bp0.e.s(lightActivityTimeSec, durationUnit), durationUnit2), (int) a.v(bp0.e.s(moderateActivityTimeSec, durationUnit), durationUnit2), (int) a.v(bp0.e.s(highActivityTimeSec, durationUnit), durationUnit2), (int) a.v(bp0.e.s(restingTimeSec, durationUnit), durationUnit2));
        }
        return iNativeCalculateWearPercentage;
    }

    public final FeatureSessionResult checkFeatureSession(int eventTypeValue, int statusValue) {
        return checkFeatureSession((byte) eventTypeValue, (byte) statusValue);
    }

    public final void close() {
        synchronized (lock) {
            try {
                EcoreWrapper ecoreWrapper = INSTANCE;
                if (ecoreWrapper.getInitialized()) {
                    ecoreWrapper.nativeClose();
                }
                ecoreListener = null;
                w0 w0Var = _initializedFlow;
                Boolean bool = Boolean.FALSE;
                l1 l1Var = (l1) w0Var;
                l1Var.getClass();
                l1Var.l(null, bool);
                Unit unit = Unit.INSTANCE;
            } catch (Throwable th) {
                throw th;
            }
        }
    }

    public final void correctIbi$ecorelibrary_release(int ibi, int amplitude, long timestamp, Function1<? super IbiAndAmplitudeEvent.Corrected, Unit> eventCorrectedListener) {
        f.l(eventCorrectedListener, "eventCorrectedListener");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            ibiAndAmpEventCorrectedListener = eventCorrectedListener;
            ecoreWrapper.nativeIbiCorrection(ibi, amplitude, timestamp);
            Unit unit = Unit.INSTANCE;
        }
    }

    public final int deserializePersistentStateV2(byte[] persistentData) {
        int iNativeDeserializePersistentStateV2;
        f.l(persistentData, "persistentData");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeDeserializePersistentStateV2 = ecoreWrapper.nativeDeserializePersistentStateV2(persistentData, persistentData.length);
        }
        return iNativeDeserializePersistentStateV2;
    }

    public final List<DetectedBedtime> detectBedtime(byte[] motionSeconds, long[] motionTimestampsMillis, int[] temperatureCentiDegrees, long[] temperatureTimestampsMillis, List<HrMeasurementPeriod> hrMeasurementPeriods, int averageTemperatureCentiDegrees, List<DetectedBedtime> previousBedtimes, boolean reportNapsImmediately) {
        List<DetectedBedtime> listJ0;
        f.l(motionSeconds, "motionSeconds");
        f.l(motionTimestampsMillis, "motionTimestampsMillis");
        f.l(temperatureCentiDegrees, "temperatureCentiDegrees");
        f.l(temperatureTimestampsMillis, "temperatureTimestampsMillis");
        f.l(hrMeasurementPeriods, "hrMeasurementPeriods");
        f.l(previousBedtimes, "previousBedtimes");
        synchronized (lock) {
            try {
                EcoreWrapper ecoreWrapper = INSTANCE;
                if (!ecoreWrapper.getInitialized()) {
                    throw new IllegalStateException("Not yet initialized");
                }
                ArrayList arrayList = new ArrayList(q.D(hrMeasurementPeriods, 10));
                Iterator<T> it = hrMeasurementPeriods.iterator();
                while (it.hasNext()) {
                    arrayList.add(Long.valueOf(((HrMeasurementPeriod) it.next()).getStartMs()));
                }
                long[] jArrL1 = p.l1(arrayList);
                ArrayList arrayList2 = new ArrayList(q.D(hrMeasurementPeriods, 10));
                Iterator<T> it2 = hrMeasurementPeriods.iterator();
                while (it2.hasNext()) {
                    arrayList2.add(Long.valueOf(((HrMeasurementPeriod) it2.next()).getEndMs()));
                }
                long[] jArrL2 = p.l1(arrayList2);
                ArrayList arrayList3 = new ArrayList(q.D(previousBedtimes, 10));
                Iterator<T> it3 = previousBedtimes.iterator();
                while (it3.hasNext()) {
                    arrayList3.add(Long.valueOf(((DetectedBedtime) it3.next()).getStartMs()));
                }
                long[] jArrL3 = p.l1(arrayList3);
                ArrayList arrayList4 = new ArrayList(q.D(previousBedtimes, 10));
                Iterator<T> it4 = previousBedtimes.iterator();
                while (it4.hasNext()) {
                    arrayList4.add(Long.valueOf(((DetectedBedtime) it4.next()).getEndMs()));
                }
                long[] jArrL4 = p.l1(arrayList4);
                ArrayList arrayList5 = new ArrayList(q.D(previousBedtimes, 10));
                Iterator<T> it5 = previousBedtimes.iterator();
                while (it5.hasNext()) {
                    arrayList5.add(Boolean.valueOf(((DetectedBedtime) it5.next()).getMajorPeriod()));
                }
                DetectedBedtime[] detectedBedtimeArrNativeDetectBedtime = ecoreWrapper.nativeDetectBedtime(motionSeconds, motionTimestampsMillis, temperatureCentiDegrees, temperatureTimestampsMillis, jArrL1, jArrL2, averageTemperatureCentiDegrees, jArrL3, jArrL4, p.e1(arrayList5), reportNapsImmediately);
                listJ0 = detectedBedtimeArrNativeDetectBedtime != null ? kotlin.collections.o.J0(detectedBedtimeArrNativeDetectBedtime) : null;
            } catch (Throwable th) {
                throw th;
            }
        }
        return listJ0;
    }

    public final boolean disableFeature(int featureType) {
        boolean zNativeDisableFeature;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            zNativeDisableFeature = ecoreWrapper.nativeDisableFeature(featureType);
        }
        return zNativeDisableFeature;
    }

    public final boolean enableFeature(int featureType) {
        boolean zNativeEnableFeature;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            zNativeEnableFeature = ecoreWrapper.nativeEnableFeature(featureType);
        }
        return zNativeEnableFeature;
    }

    public final native int getAvoidSitting(int inactiveTime, int inactiveAlerts);

    public final int getBaseActivityTarget(int activityType, float multiplier) {
        int iNativeGetBaseActivityTarget;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeGetBaseActivityTarget = ecoreWrapper.nativeGetBaseActivityTarget(activityType, multiplier);
        }
        return iNativeGetBaseActivityTarget;
    }

    public final Baseline getBaseline() {
        Baseline baselineNativeGetBaseline;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            baselineNativeGetBaseline = ecoreWrapper.nativeGetBaseline();
        }
        return baselineNativeGetBaseline;
    }

    public final int getBmr(int userAge, int userWeightInKg, int userGender) {
        int iNativeGetBmr;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeGetBmr = ecoreWrapper.nativeGetBmr(userAge, userWeightInKg, userGender);
        }
        return iNativeGetBmr;
    }

    public final BaselineItem getDefaultTemperatureBaseline() {
        BaselineItem baselineItemNativeGetDefaultTemperatureBaseline;
        synchronized (lock) {
            baselineItemNativeGetDefaultTemperatureBaseline = INSTANCE.nativeGetDefaultTemperatureBaseline();
        }
        return baselineItemNativeGetDefaultTemperatureBaseline;
    }

    public final native int getDoExercise(int exerciseFrequency, int exerciseAmount);

    public final String getEcoreVersion() {
        return ecoreVersion;
    }

    public final boolean getInitialized() {
        return ((Boolean) ((l1) _initializedFlow).getValue()).booleanValue();
    }

    public final k1 getInitializedFlow() {
        return initializedFlow;
    }

    public final long getLastRingTime() {
        long jNativeGetLastRingTime;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            jNativeGetLastRingTime = ecoreWrapper.nativeGetLastRingTime();
        }
        return jNativeGetLastRingTime;
    }

    public final PeriodPredictionOutput getPeriodPrediction(long todayDateUtcSeconds, long lastPeriodDateUtcSeconds, long lastPredictionUtcSeconds, int cycleDurationDays, int cycleIrregularityDays, long[] dataCollectedDates, int[] hrAvg, int[] temperature, int prevPredictionType) {
        PeriodPredictionOutput periodPredictionOutputNativeGetPeriodPrediction;
        f.l(dataCollectedDates, "dataCollectedDates");
        f.l(hrAvg, "hrAvg");
        f.l(temperature, "temperature");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            periodPredictionOutputNativeGetPeriodPrediction = ecoreWrapper.nativeGetPeriodPrediction(todayDateUtcSeconds, lastPeriodDateUtcSeconds, lastPredictionUtcSeconds, cycleDurationDays, cycleIrregularityDays, dataCollectedDates, hrAvg, temperature, prevPredictionType);
        }
        return periodPredictionOutputNativeGetPeriodPrediction;
    }

    public final native int getTargetCal(int targetWalking, int bmr);

    public final native int getUserBmr();

    public final void initIbiCorrection$ecorelibrary_release() {
        synchronized (lock) {
            INSTANCE.nativeInitIbiCorrection();
            Unit unit = Unit.INSTANCE;
        }
    }

    public final void initNativeLibrary() {
        System.loadLibrary("appecore");
    }

    public final boolean initRestorativeTime(int nightTimeAvgTemperature, int nightTimeAvgHr) {
        boolean zNativeInitRestorativeTime;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            zNativeInitRestorativeTime = ecoreWrapper.nativeInitRestorativeTime(nightTimeAvgTemperature, nightTimeAvgHr);
        }
        return zNativeInitRestorativeTime;
    }

    public final boolean initSleepPeriods(SleepPeriodInitInput[] sleepPeriods) {
        boolean zNativeSetPreviousSleepPeriods;
        f.l(sleepPeriods, "sleepPeriods");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            zNativeSetPreviousSleepPeriods = ecoreWrapper.nativeSetPreviousSleepPeriods(sleepPeriods);
        }
        return zNativeSetPreviousSleepPeriods;
    }

    public final boolean initSleepRegularity(SleepRegularityInitInput[] sleepRegularityInitInputs) {
        boolean zNativeInitSleepRegularity;
        f.l(sleepRegularityInitInputs, "sleepRegularityInitInputs");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            zNativeInitSleepRegularity = ecoreWrapper.nativeInitSleepRegularity(sleepRegularityInitInputs);
        }
        return zNativeInitSleepRegularity;
    }

    public final long initialize(byte[] macAddress, byte[] persistentStateV1, boolean isPersistentStateV2, byte[] activityTypes, Listener listener, boolean statelessDebugRecordEnabled) {
        long jNativeInitialize;
        f.l(macAddress, "macAddress");
        f.l(listener, "listener");
        synchronized (lock) {
            try {
                EcoreWrapper ecoreWrapper = INSTANCE;
                if (ecoreWrapper.getInitialized()) {
                    throw new IllegalStateException("Already initialized");
                }
                ecoreListener = listener;
                if (activityTypes == null) {
                    activityTypes = new byte[0];
                }
                jNativeInitialize = ecoreWrapper.nativeInitialize(macAddress, persistentStateV1, activityTypes, isPersistentStateV2, statelessDebugRecordEnabled);
                w0 w0Var = _initializedFlow;
                Boolean bool = Boolean.TRUE;
                l1 l1Var = (l1) w0Var;
                l1Var.getClass();
                l1Var.l(null, bool);
            } catch (Throwable th) {
                throw th;
            }
        }
        return jNativeInitialize;
    }

    public final boolean isEnabled(int featureType) {
        boolean zNativeIsEnabled;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            zNativeIsEnabled = ecoreWrapper.nativeIsEnabled(featureType);
        }
        return zNativeIsEnabled;
    }

    public final int latestStatefulCycleDayType() {
        int iNativeLatestCycleDayType;
        synchronized (lock) {
            iNativeLatestCycleDayType = INSTANCE.nativeLatestCycleDayType();
        }
        return iNativeLatestCycleDayType;
    }

    public final native int met320LowerLimitForLight();

    public final native int met320LowerLimitForModerate();

    public final native int met320LowerLimitForSedentary();

    public final native int met320LowerLimitForVigorous();

    public final native void metSetUserInfo(int userAge, int userGender);

    public final native int metToClass(int met320);

    public final native BedtimeEditLimitsInfo nativeBedtimeEditLimits(int sleepPeriodId, long resolvedTimeUtc);

    public final native int nativeCalculateCalories(int mets32);

    public final native int nativeMetTimes32ToU8(int met32);

    public final native int nativeRecalculateSleep(byte[] bedtimeEditEvent);

    public final void notifyFactoryResetFinished() {
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            ecoreWrapper.nativeNotifyFactoryResetFinished();
            Unit unit = Unit.INSTANCE;
        }
    }

    public final ArrayList<ParsedJzLogEvent> parseJzLog(ByteBuffer jzLogBytes) {
        ArrayList<ParsedJzLogEvent> arrayListNativeParseJzLog;
        f.l(jzLogBytes, "jzLogBytes");
        if (!jzLogBytes.isDirect()) {
            throw new IllegalArgumentException("parseJzLog must be called with a direct bytebuffer");
        }
        if (jzLogBytes.position() != 0) {
            throw new IllegalArgumentException("parseJzLog must be called with bytebuffer's position at 0");
        }
        synchronized (lock) {
            arrayListNativeParseJzLog = INSTANCE.nativeParseJzLog(jzLogBytes);
        }
        return arrayListNativeParseJzLog;
    }

    public final PostProcessEventsResult postProcessEvents(byte[] ringEvents, int ringTime, long utcTime) {
        PostProcessEventsResult postProcessEventsResultNativePostProcessEvents;
        f.l(ringEvents, "ringEvents");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            int length = ringEvents.length / 20;
            b bVar = Timber.f107120a;
            bVar.p(EcoreConstsKt.ECORE_TAG);
            bVar.a("Ecore Process Ring Events: (Post Process) Start - events (" + length + "), bytes (" + ringEvents.length + "), ringTime (" + ringTime + "), utcTime (" + utcTime + ")", new Object[0]);
            postProcessEventsResultNativePostProcessEvents = ecoreWrapper.nativePostProcessEvents(ringEvents, length, ringTime, utcTime);
            bVar.p(EcoreConstsKt.ECORE_TAG);
            StringBuilder sb2 = new StringBuilder("Ecore Process Ring Events: (Post Process) Finish - result (");
            sb2.append(postProcessEventsResultNativePostProcessEvents);
            sb2.append(")");
            bVar.a(sb2.toString(), new Object[0]);
        }
        return postProcessEventsResultNativePostProcessEvents;
    }

    public final int processActivityEvent(byte[] activityEvent) {
        int iNativeProcessActivityEvent;
        f.l(activityEvent, "activityEvent");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeProcessActivityEvent = ecoreWrapper.nativeProcessActivityEvent(activityEvent);
        }
        return iNativeProcessActivityEvent;
    }

    public final boolean processEvents(byte[] ringEvents) {
        boolean zNativeProcessEvents;
        f.l(ringEvents, "ringEvents");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            int length = ringEvents.length / 20;
            b bVar = Timber.f107120a;
            bVar.p(EcoreConstsKt.ECORE_TAG);
            bVar.a("Ecore Process Ring Events: Start - events (" + length + "), bytes (" + ringEvents.length + ")", new Object[0]);
            zNativeProcessEvents = ecoreWrapper.nativeProcessEvents(ringEvents, length);
            if (!zNativeProcessEvents) {
                bVar.p(EcoreConstsKt.ECORE_TAG);
                bVar.f(new IllegalArgumentException("Ecore Process Ring Events: Finish - failed"), "Ecore Process Ring Events: Finish - failed", new Object[0]);
            }
        }
        return zNativeProcessEvents;
    }

    public final int processRestModeEvent(byte[] restModeEvent) {
        int iNativeProcessRestModeEvent;
        f.l(restModeEvent, "restModeEvent");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeProcessRestModeEvent = ecoreWrapper.nativeProcessRestModeEvent(restModeEvent);
        }
        return iNativeProcessRestModeEvent;
    }

    public final boolean processRingData(byte[] ringData) {
        boolean zNativeProcessRingData;
        f.l(ringData, "ringData");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            b bVar = Timber.f107120a;
            bVar.p(EcoreConstsKt.ECORE_TAG);
            bVar.a("Ecore processRingData: bytes (" + ringData.length + ")", new Object[0]);
            zNativeProcessRingData = ecoreWrapper.nativeProcessRingData(ringData);
            if (!zNativeProcessRingData && ringData.length != 0) {
                bVar.p(EcoreConstsKt.ECORE_TAG);
                bVar.f(new IllegalStateException("Ecore processRingData: failed"), "Ecore processRingData: failed", new Object[0]);
            }
        }
        return zNativeProcessRingData;
    }

    public final void produceActInfo() {
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            ecoreWrapper.nativeProduceActInfo();
            Unit unit = Unit.INSTANCE;
        }
    }

    public final int recalculateSleep(byte[] encodeBedtimeEvent) {
        int iNativeRecalculateSleep;
        f.l(encodeBedtimeEvent, "encodeBedtimeEvent");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeRecalculateSleep = ecoreWrapper.nativeRecalculateSleep(encodeBedtimeEvent);
        }
        return iNativeRecalculateSleep;
    }

    public final void retrieveEcoreVersion() {
        ecoreVersion = nativeGetEcoreVersion().formatted();
    }

    public final void runSynchronized(Function0<Unit> block) {
        f.l(block, "block");
        synchronized (lock) {
            block.invoke();
        }
    }

    public final byte[] serializePersistentStateV1() {
        byte[] bArrNativeSerializePersistentStateV1;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            bArrNativeSerializePersistentStateV1 = ecoreWrapper.nativeSerializePersistentStateV1();
        }
        return bArrNativeSerializePersistentStateV1;
    }

    public final int serializePersistentStateV2() {
        int iNativeSerializePersistentStateV2;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeSerializePersistentStateV2 = ecoreWrapper.nativeSerializePersistentStateV2();
        }
        return iNativeSerializePersistentStateV2;
    }

    public final int setBaseline(Baseline baseline) {
        int iNativeSetBaseline;
        f.l(baseline, "baseline");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            iNativeSetBaseline = ecoreWrapper.nativeSetBaseline(baseline);
        }
        return iNativeSetBaseline;
    }

    public final boolean setFeature(int featureType, int value) {
        boolean zNativeSetFeature;
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            zNativeSetFeature = ecoreWrapper.nativeSetFeature(featureType, value);
        }
        return zNativeSetFeature;
    }

    public final void setUserInfo(int userAge, int userWeightInKg, int userGender, int targetType, int targetMultiplier) {
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (!ecoreWrapper.getInitialized()) {
                throw new IllegalStateException("Not yet initialized");
            }
            ecoreWrapper.nativeSetUserInfo(userAge, userWeightInKg, userGender, targetType, targetMultiplier);
            Unit unit = Unit.INSTANCE;
        }
    }

    public final ArrayList<HrHrvOutputInfo> statelessCalculateDHR(int averageNightTimeHrTimes100, long startTimeUtcMillis, long endTimeUtcMillis, int tzOffsetSeconds, List<Integer> ibi, List<Integer> validity, List<Integer> quality) {
        ArrayList<HrHrvOutputInfo> arrayListNativeStatelessCalculateDHR;
        f.l(ibi, "ibi");
        f.l(validity, "validity");
        f.l(quality, "quality");
        synchronized (lock) {
            arrayListNativeStatelessCalculateDHR = INSTANCE.nativeStatelessCalculateDHR(averageNightTimeHrTimes100, startTimeUtcMillis, endTimeUtcMillis, tzOffsetSeconds, p.j1(ibi), p.j1(validity), p.j1(quality));
        }
        return arrayListNativeStatelessCalculateDHR;
    }

    public final List<IbiAndAmplitudeEvent.Corrected> statelessCorrectIbiEvents(long[] ibiTimestamps, int[] ibis, int[] amplitudes, long[] stateChangeTimestamps, int[] stateChangeStates, long[] wearTimestamps, int[] wearStates) {
        f.l(ibiTimestamps, "ibiTimestamps");
        f.l(ibis, "ibis");
        f.l(amplitudes, "amplitudes");
        f.l(stateChangeTimestamps, "stateChangeTimestamps");
        f.l(stateChangeStates, "stateChangeStates");
        f.l(wearTimestamps, "wearTimestamps");
        f.l(wearStates, "wearStates");
        if (ibiTimestamps.length == 0) {
            return EmptyList.f95994a;
        }
        if (ibiTimestamps.length != ibis.length || ibis.length != amplitudes.length) {
            throw new IllegalArgumentException(tq0.a.n(amplitudes.length, ")", m.j("IBI arrays must have matching lengths (timestamps=", ", ibis=", ibiTimestamps.length, ibis.length, ", amplitudes=")).toString());
        }
        if (stateChangeTimestamps.length != stateChangeStates.length) {
            throw new IllegalArgumentException(e.q("State change arrays must have matching lengths (timestamps=", ", states=", stateChangeTimestamps.length, stateChangeStates.length, ")").toString());
        }
        if (wearTimestamps.length != wearStates.length) {
            throw new IllegalArgumentException(e.q("Wear arrays must have matching lengths (timestamps=", ", states=", wearTimestamps.length, wearStates.length, ")").toString());
        }
        ArrayList arrayList = new ArrayList();
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            ecoreWrapper.initIbiCorrection$ecorelibrary_release();
            Function1<? super IbiAndAmplitudeEvent.Corrected, Unit> function1 = ibiAndAmpEventCorrectedListener;
            ibiAndAmpEventCorrectedListener = new x(5, arrayList);
            ecoreWrapper.nativeIbiCorrectionStateless(ibiTimestamps, ibis, amplitudes, stateChangeTimestamps, stateChangeStates, wearTimestamps, wearStates);
            ibiAndAmpEventCorrectedListener = function1;
            Unit unit = Unit.INSTANCE;
        }
        return arrayList;
    }

    public final native short unpackMetLevel(byte packedMetLevel);

    public final int vo2MaxAnthropometricEstimation(int age, float weight, int gender) {
        int iI0;
        synchronized (lock) {
            iI0 = hm0.b.i0(INSTANCE.calculateVo2MaxAnthropometric(age, weight, gender));
        }
        return iI0;
    }

    public final int vo2MaxUkk6MinEstimation(int age, float weight, float height, int gender, float hr, float distance) {
        int iI0;
        synchronized (lock) {
            iI0 = hm0.b.i0(INSTANCE.calculateVo2MaxUkk6Min(age, weight, gender, distance, height, hr));
        }
        return iI0;
    }

    public final FeatureSessionResult checkFeatureSession(byte eventTypeValue, byte statusValue) {
        return FeatureSessionResult.INSTANCE.getByValue(nativeCheckFeatureSession(eventTypeValue, statusValue));
    }

    public final DailyOutputInfo calculateDailySleepReadiness(long sleepDayUtcSeconds, int dayNumber, Baseline baseline, SleepPeriodInput[] sleepPeriodsInput, PreviousDayInput previousDayInput, ReadinessScoreHistoryInput readinessScoreHistoryInput, ChronotypeInput chronotypeInput, RestModeInput restModeInput, int cycleDayType) {
        DailyOutputInfo dailyOutputInfoNativeGetDailyOutputsStateless;
        f.l(baseline, "baseline");
        f.l(sleepPeriodsInput, "sleepPeriodsInput");
        f.l(previousDayInput, "previousDayInput");
        f.l(readinessScoreHistoryInput, "readinessScoreHistoryInput");
        f.l(chronotypeInput, "chronotypeInput");
        f.l(restModeInput, "restModeInput");
        synchronized (lock) {
            EcoreWrapper ecoreWrapper = INSTANCE;
            if (ecoreWrapper.getInitialized()) {
                b bVar = Timber.f107120a;
                bVar.p("NSSA");
                bVar.a("Calculate DailyOutputs: cycleDayType (%d)", Integer.valueOf(cycleDayType));
                dailyOutputInfoNativeGetDailyOutputsStateless = ecoreWrapper.nativeGetDailyOutputsStateless(sleepDayUtcSeconds, dayNumber, sleepPeriodsInput, previousDayInput, baseline, readinessScoreHistoryInput, chronotypeInput, restModeInput, cycleDayType);
            } else {
                throw new IllegalStateException("Not yet initialized");
            }
        }
        return dailyOutputInfoNativeGetDailyOutputsStateless;
    }
}
