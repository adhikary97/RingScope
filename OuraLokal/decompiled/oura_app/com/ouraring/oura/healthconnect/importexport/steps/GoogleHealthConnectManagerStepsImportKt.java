package com.ouraring.oura.healthconnect.importexport.steps;

import androidx.fragment.app.w;
import com.ouraring.core.coroutine.k;
import com.ouraring.core.model.ClientConfigurationExtKt;
import com.ouraring.core.model.backend.ClientConfigurationService;
import com.ouraring.core.realm.assa.query.o;
import com.ouraring.core.realm.events.c1;
import com.ouraring.core.realm.model.dist.android.TimeseriesDbImportedStepCount;
import com.ouraring.core.realm.model.dist.android.TimeseriesModels;
import com.ouraring.oura.healthconnect.GoogleHealthConnectManager;
import com.ouraring.oura.healthconnect.GoogleHealthConnectManagerExtKt;
import com.ouraring.oura.healthconnect.data.partners.GoogleHealthConnectPartnersKt;
import com.ouraring.ourakit.SyncState;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import k6.l1;
import kotlin.Metadata;
import kotlin.Result;
import kotlin.Unit;
import kotlin.collections.q;
import kotlin.coroutines.intrinsics.CoroutineSingletons;
import kotlin.coroutines.jvm.internal.ContinuationImpl;
import kotlin.coroutines.jvm.internal.SuspendLambda;
import kotlin.jvm.functions.Function2;
import kotlin.jvm.functions.Function3;
import kotlin.jvm.internal.f;
import kotlinx.coroutines.b0;
import kotlinx.coroutines.flow.h;
import kotlinx.coroutines.flow.i;
import kotlinx.coroutines.flow.j;
import kotlinx.coroutines.flow.u;
import kotlinx.coroutines.z;
import mm0.d;
import timber.log.Timber;
import wl0.b;
import xl0.c;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes5.dex */
@Metadata(d1 = {"\u0000>\n\u0002\u0018\u0002\n\u0002\u0010\u0002\n\u0002\b\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\b\u0004\n\u0002\u0010\t\n\u0002\u0018\u0002\n\u0002\b\u0004\n\u0002\u0010\u0003\n\u0002\b\u0003\n\u0002\u0010 \n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0003\u001a\u0011\u0010\u0002\u001a\u00020\u0001*\u00020\u0000¢\u0006\u0004\b\u0002\u0010\u0003\u001a.\u0010\b\u001a\u00020\u0001*\u00020\u00002\n\u0010\u0006\u001a\u00060\u0004j\u0002`\u00052\f\b\u0002\u0010\u0007\u001a\u00060\u0004j\u0002`\u0005H\u0082@¢\u0006\u0004\b\b\u0010\t\u001a#\u0010\u000e\u001a\u00020\u00042\n\u0010\f\u001a\u00060\nj\u0002`\u000b2\u0006\u0010\r\u001a\u00020\nH\u0002¢\u0006\u0004\b\u000e\u0010\u000f\u001a\u0017\u0010\u0012\u001a\u00020\u00012\u0006\u0010\u0011\u001a\u00020\u0010H\u0002¢\u0006\u0004\b\u0012\u0010\u0013\u001a(\u0010\u0018\u001a\b\u0012\u0004\u0012\u00020\u00010\u0017*\u00020\u00002\f\u0010\u0016\u001a\b\u0012\u0004\u0012\u00020\u00150\u0014H\u0082@¢\u0006\u0004\b\u0018\u0010\u0019¨\u0006\u001a"}, d2 = {"Lcom/ouraring/oura/healthconnect/GoogleHealthConnectManager;", "", "importSteps", "(Lcom/ouraring/oura/healthconnect/GoogleHealthConnectManager;)V", "Ljava/time/Instant;", "Lcom/ouraring/oura/healthconnect/importexport/JavaInstant;", "startTime", "endTime", "syncSteps", "(Lcom/ouraring/oura/healthconnect/GoogleHealthConnectManager;Ljava/time/Instant;Ljava/time/Instant;Lwl0/b;)Ljava/lang/Object;", "", "Lcom/ouraring/core/realm/model/dist/android/TimestampMillis;", "lastLoad", "syncDaysLimit", "startDateFromLastImport", "(JJ)Ljava/time/Instant;", "", "e", "errorSyncingSteps", "(Ljava/lang/Throwable;)V", "", "Lk6/l1;", "steps", "Lkotlin/Result;", "saveSteps", "(Lcom/ouraring/oura/healthconnect/GoogleHealthConnectManager;Ljava/util/List;Lwl0/b;)Ljava/lang/Object;", "healthconnect_release"}, k = 2, mv = {2, 2, 0}, xi = 48)
public final class GoogleHealthConnectManagerStepsImportKt {

    /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$3, reason: invalid class name */
    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @c(c = "com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$3", f = "GoogleHealthConnectManagerStepsImport.kt", l = {33, 33}, m = "invokeSuspend", v = 1)
    @Metadata(d1 = {"\u0000\f\n\u0000\n\u0002\u0010\u0002\n\u0000\n\u0002\u0018\u0002\u0010\u0000\u001a\u00020\u00012\u0006\u0010\u0002\u001a\u00020\u0003H\n"}, d2 = {"<anonymous>", "", "it", "Lcom/ouraring/ourakit/SyncState;"}, k = 3, mv = {2, 2, 0}, xi = 48)
    public static final class AnonymousClass3 extends SuspendLambda implements Function2<SyncState, b<? super Unit>, Object> {
        final /* synthetic */ GoogleHealthConnectManager $this_importSteps;
        Object L$0;
        int label;

        /* JADX WARN: 'super' call moved to the top of the method (can break code semantics) */
        public AnonymousClass3(GoogleHealthConnectManager googleHealthConnectManager, b<? super AnonymousClass3> bVar) {
            super(2, bVar);
            this.$this_importSteps = googleHealthConnectManager;
        }

        @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
        public final b<Unit> create(Object obj, b<?> bVar) {
            return new AnonymousClass3(this.$this_importSteps, bVar);
        }

        @Override // kotlin.jvm.functions.Function2
        public final Object invoke(SyncState syncState, b<? super Unit> bVar) {
            return ((AnonymousClass3) create(syncState, bVar)).invokeSuspend(Unit.INSTANCE);
        }

        /* JADX WARN: Code restructure failed: missing block: B:18:0x004e, code lost:
        
            if (com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt.syncSteps$default(r3, r4, null, r9, 2, null) == r0) goto L19;
         */
        @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
        /*
            Code decompiled incorrectly, please refer to instructions dump.
            To view partially-correct add '--show-bad-code' argument
        */
        public final java.lang.Object invokeSuspend(java.lang.Object r10) {
            /*
                r9 = this;
                kotlin.coroutines.intrinsics.CoroutineSingletons r0 = kotlin.coroutines.intrinsics.CoroutineSingletons.COROUTINE_SUSPENDED
                int r1 = r9.label
                r2 = 2
                r3 = 1
                if (r1 == 0) goto L21
                if (r1 == r3) goto L18
                if (r1 != r2) goto L10
                kotlin.b.b(r10)     // Catch: java.lang.Exception -> L51
                goto L56
            L10:
                java.lang.IllegalStateException r9 = new java.lang.IllegalStateException
                java.lang.String r10 = "call to 'resume' before 'invoke' with coroutine"
                r9.<init>(r10)
                throw r9
            L18:
                java.lang.Object r1 = r9.L$0
                com.ouraring.oura.healthconnect.GoogleHealthConnectManager r1 = (com.ouraring.oura.healthconnect.GoogleHealthConnectManager) r1
                kotlin.b.b(r10)     // Catch: java.lang.Exception -> L51
            L1f:
                r3 = r1
                goto L35
            L21:
                kotlin.b.b(r10)
                com.ouraring.oura.healthconnect.GoogleHealthConnectManager r1 = r9.$this_importSteps     // Catch: java.lang.Exception -> L51
                com.ouraring.oura.healthconnect.data.GoogleHealthConnectDataStore r10 = r1.getDataStore()     // Catch: java.lang.Exception -> L51
                r9.L$0 = r1     // Catch: java.lang.Exception -> L51
                r9.label = r3     // Catch: java.lang.Exception -> L51
                java.lang.Object r10 = r10.lastStepsSyncTime(r9)     // Catch: java.lang.Exception -> L51
                if (r10 != r0) goto L1f
                goto L50
            L35:
                java.lang.Number r10 = (java.lang.Number) r10     // Catch: java.lang.Exception -> L51
                long r4 = r10.longValue()     // Catch: java.lang.Exception -> L51
                r6 = 7
                java.time.Instant r4 = com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt.access$startDateFromLastImport(r4, r6)     // Catch: java.lang.Exception -> L51
                r10 = 0
                r9.L$0 = r10     // Catch: java.lang.Exception -> L51
                r9.label = r2     // Catch: java.lang.Exception -> L51
                r5 = 0
                r7 = 2
                r8 = 0
                r6 = r9
                java.lang.Object r9 = com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt.syncSteps$default(r3, r4, r5, r6, r7, r8)     // Catch: java.lang.Exception -> L51
                if (r9 != r0) goto L56
            L50:
                return r0
            L51:
                r0 = move-exception
                r9 = r0
                com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt.access$errorSyncingSteps(r9)
            L56:
                kotlin.Unit r9 = kotlin.Unit.INSTANCE
                return r9
            */
            throw new UnsupportedOperationException("Method not decompiled: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt.AnonymousClass3.invokeSuspend(java.lang.Object):java.lang.Object");
        }
    }

    /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$4, reason: invalid class name */
    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @c(c = "com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$4", f = "GoogleHealthConnectManagerStepsImport.kt", l = {}, m = "invokeSuspend", v = 1)
    @Metadata(d1 = {"\u0000\u0016\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0010\u0003\n\u0000\n\u0002\u0010\u0002\n\u0002\b\u0002\u0010\u0005\u001a\u00020\u0004*\b\u0012\u0004\u0012\u00020\u00010\u00002\u0006\u0010\u0003\u001a\u00020\u0002H\n¢\u0006\u0004\b\u0005\u0010\u0006"}, d2 = {"Lkotlinx/coroutines/flow/i;", "Lcom/ouraring/ourakit/SyncState;", "", "it", "", "<anonymous>", "(Lkotlinx/coroutines/flow/i;Ljava/lang/Throwable;)V"}, k = 3, mv = {2, 2, 0})
    public static final class AnonymousClass4 extends SuspendLambda implements Function3<i, Throwable, b<? super Unit>, Object> {
        /* synthetic */ Object L$0;
        int label;

        public AnonymousClass4(b<? super AnonymousClass4> bVar) {
            super(3, bVar);
        }

        @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
        public final Object invokeSuspend(Object obj) {
            Throwable th = (Throwable) this.L$0;
            CoroutineSingletons coroutineSingletons = CoroutineSingletons.COROUTINE_SUSPENDED;
            if (this.label != 0) {
                throw new IllegalStateException("call to 'resume' before 'invoke' with coroutine");
            }
            kotlin.b.b(obj);
            GoogleHealthConnectManagerStepsImportKt.errorSyncingSteps(th);
            return Unit.INSTANCE;
        }

        @Override // kotlin.jvm.functions.Function3
        public final Object invoke(i iVar, Throwable th, b<? super Unit> bVar) {
            AnonymousClass4 anonymousClass4 = new AnonymousClass4(bVar);
            anonymousClass4.L$0 = th;
            return anonymousClass4.invokeSuspend(Unit.INSTANCE);
        }
    }

    /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$saveSteps$1, reason: invalid class name */
    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @c(c = "com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt", f = "GoogleHealthConnectManagerStepsImport.kt", l = {128}, m = "saveSteps", v = 1)
    @Metadata(k = 3, mv = {2, 2, 0}, xi = 48)
    public static final class AnonymousClass1 extends ContinuationImpl {
        int I$0;
        int I$1;
        Object L$0;
        Object L$1;
        Object L$2;
        Object L$3;
        Object L$4;
        Object L$5;
        Object L$6;
        int label;
        /* synthetic */ Object result;

        public AnonymousClass1(b<? super AnonymousClass1> bVar) {
            super(bVar);
        }

        @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
        public final Object invokeSuspend(Object obj) {
            this.result = obj;
            this.label |= Integer.MIN_VALUE;
            Object objSaveSteps = GoogleHealthConnectManagerStepsImportKt.saveSteps(null, null, this);
            return objSaveSteps == CoroutineSingletons.COROUTINE_SUSPENDED ? objSaveSteps : new Result(objSaveSteps);
        }
    }

    /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$syncSteps$2, reason: invalid class name */
    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @c(c = "com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$syncSteps$2", f = "GoogleHealthConnectManagerStepsImport.kt", l = {53, 67, 68}, m = "invokeSuspend", v = 1)
    @Metadata(d1 = {"\u0000\f\n\u0002\u0018\u0002\n\u0002\u0010\u0002\n\u0002\b\u0002\u0010\u0002\u001a\u00020\u0001*\u00020\u0000H\n¢\u0006\u0004\b\u0002\u0010\u0003"}, d2 = {"Lkotlinx/coroutines/z;", "", "<anonymous>", "(Lkotlinx/coroutines/z;)V"}, k = 3, mv = {2, 2, 0})
    public static final class AnonymousClass2 extends SuspendLambda implements Function2<z, b<? super Unit>, Object> {
        final /* synthetic */ Instant $endTime;
        final /* synthetic */ Instant $startTime;
        final /* synthetic */ GoogleHealthConnectManager $this_syncSteps;
        int I$0;
        Object L$0;
        Object L$1;
        Object L$2;
        Object L$3;
        int label;

        /* JADX WARN: 'super' call moved to the top of the method (can break code semantics) */
        public AnonymousClass2(Instant instant, Instant instant2, GoogleHealthConnectManager googleHealthConnectManager, b<? super AnonymousClass2> bVar) {
            super(2, bVar);
            this.$startTime = instant;
            this.$endTime = instant2;
            this.$this_syncSteps = googleHealthConnectManager;
        }

        @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
        public final b<Unit> create(Object obj, b<?> bVar) {
            return new AnonymousClass2(this.$startTime, this.$endTime, this.$this_syncSteps, bVar);
        }

        /* JADX WARN: Code duplicated, block: B:40:0x00f0  */
        /* JADX WARN: Code restructure failed: missing block: B:41:0x010f, code lost:
        
            if (r1.setLastStepsSyncTime(r7, r10) == r0) goto L42;
         */
        @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
        /*
            Code decompiled incorrectly, please refer to instructions dump.
            To view partially-correct add '--show-bad-code' argument
        */
        public final java.lang.Object invokeSuspend(java.lang.Object r11) {
            /*
                Method dump skipped, instruction units count: 285
                To view this dump add '--comments-level debug' option
            */
            throw new UnsupportedOperationException("Method not decompiled: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt.AnonymousClass2.invokeSuspend(java.lang.Object):java.lang.Object");
        }

        @Override // kotlin.jvm.functions.Function2
        public final Object invoke(z zVar, b<? super Unit> bVar) {
            return ((AnonymousClass2) create(zVar, bVar)).invokeSuspend(Unit.INSTANCE);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final void errorSyncingSteps(Throwable th) {
        ir0.b bVar = Timber.f107120a;
        bVar.p(GoogleHealthConnectManager.TAG);
        bVar.d(w.j("error syncing steps: ", th.getMessage()), new Object[0]);
    }

    public static final void importSteps(final GoogleHealthConnectManager googleHealthConnectManager) {
        f.l(googleHealthConnectManager, "<this>");
        final h hVarRingSyncComplete = GoogleHealthConnectManagerExtKt.ringSyncComplete(googleHealthConnectManager);
        final h hVar = new h() { // from class: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$1

            /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$1$2, reason: invalid class name */
            /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
            @Metadata(k = 3, mv = {2, 2, 0}, xi = 48)
            public static final class AnonymousClass2<T> implements i {
                final /* synthetic */ GoogleHealthConnectManager $this_importSteps$inlined;
                final /* synthetic */ i $this_unsafeFlow;

                /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$1$2$1, reason: invalid class name */
                @c(c = "com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$1$2", f = "GoogleHealthConnectManagerStepsImport.kt", l = {50}, m = "emit", v = 1)
                @Metadata(k = 3, mv = {2, 2, 0}, xi = 48)
                public static final class AnonymousClass1 extends ContinuationImpl {
                    int I$0;
                    Object L$0;
                    Object L$1;
                    Object L$2;
                    Object L$3;
                    int label;
                    /* synthetic */ Object result;

                    public AnonymousClass1(b bVar) {
                        super(bVar);
                    }

                    @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
                    public final Object invokeSuspend(Object obj) {
                        this.result = obj;
                        this.label |= Integer.MIN_VALUE;
                        return AnonymousClass2.this.emit(null, this);
                    }
                }

                public AnonymousClass2(i iVar, GoogleHealthConnectManager googleHealthConnectManager) {
                    this.$this_unsafeFlow = iVar;
                    this.$this_importSteps$inlined = googleHealthConnectManager;
                }

                /* JADX WARN: Code duplicated, block: B:7:0x0013  */
                @Override // kotlinx.coroutines.flow.i
                public final Object emit(Object obj, b bVar) {
                    AnonymousClass1 anonymousClass1;
                    if (bVar instanceof AnonymousClass1) {
                        anonymousClass1 = (AnonymousClass1) bVar;
                        int i11 = anonymousClass1.label;
                        if ((i11 & Integer.MIN_VALUE) != 0) {
                            anonymousClass1.label = i11 - Integer.MIN_VALUE;
                        } else {
                            anonymousClass1 = new AnonymousClass1(bVar);
                        }
                    } else {
                        anonymousClass1 = new AnonymousClass1(bVar);
                    }
                    Object obj2 = anonymousClass1.result;
                    CoroutineSingletons coroutineSingletons = CoroutineSingletons.COROUTINE_SUSPENDED;
                    int i12 = anonymousClass1.label;
                    if (i12 == 0) {
                        kotlin.b.b(obj2);
                        i iVar = this.$this_unsafeFlow;
                        ClientConfigurationService.ClientConfiguration clientConfiguration = (ClientConfigurationService.ClientConfiguration) this.$this_importSteps$inlined.getClientConfigRelay().f42475a.get();
                        if (!(clientConfiguration != null && ClientConfigurationExtKt.isChurnedOut(clientConfiguration))) {
                            anonymousClass1.L$0 = null;
                            anonymousClass1.L$1 = null;
                            anonymousClass1.L$2 = null;
                            anonymousClass1.L$3 = null;
                            anonymousClass1.I$0 = 0;
                            anonymousClass1.label = 1;
                            if (iVar.emit(obj, anonymousClass1) == coroutineSingletons) {
                                return coroutineSingletons;
                            }
                        }
                    } else {
                        if (i12 != 1) {
                            throw new IllegalStateException("call to 'resume' before 'invoke' with coroutine");
                        }
                        kotlin.b.b(obj2);
                    }
                    return Unit.INSTANCE;
                }
            }

            @Override // kotlinx.coroutines.flow.h
            public Object collect(i iVar, b bVar) {
                Object objCollect = hVarRingSyncComplete.collect(new AnonymousClass2(iVar, googleHealthConnectManager), bVar);
                return objCollect == CoroutineSingletons.COROUTINE_SUSPENDED ? objCollect : Unit.INSTANCE;
            }
        };
        j.I(new u(new c1(4, new AnonymousClass3(googleHealthConnectManager, null), j.S(new h() { // from class: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2

            /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2, reason: invalid class name */
            /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
            @Metadata(k = 3, mv = {2, 2, 0}, xi = 48)
            public static final class AnonymousClass2<T> implements i {
                final /* synthetic */ GoogleHealthConnectManager $this_importSteps$inlined;
                final /* synthetic */ i $this_unsafeFlow;

                /* JADX INFO: renamed from: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2$1, reason: invalid class name */
                @c(c = "com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2", f = "GoogleHealthConnectManagerStepsImport.kt", l = {51, 50}, m = "emit", v = 1)
                @Metadata(k = 3, mv = {2, 2, 0}, xi = 48)
                public static final class AnonymousClass1 extends ContinuationImpl {
                    int I$0;
                    int I$1;
                    Object L$0;
                    Object L$1;
                    Object L$2;
                    Object L$3;
                    Object L$4;
                    Object L$5;
                    int label;
                    /* synthetic */ Object result;

                    public AnonymousClass1(b bVar) {
                        super(bVar);
                    }

                    @Override // kotlin.coroutines.jvm.internal.BaseContinuationImpl
                    public final Object invokeSuspend(Object obj) {
                        this.result = obj;
                        this.label |= Integer.MIN_VALUE;
                        return AnonymousClass2.this.emit(null, this);
                    }
                }

                public AnonymousClass2(i iVar, GoogleHealthConnectManager googleHealthConnectManager) {
                    this.$this_unsafeFlow = iVar;
                    this.$this_importSteps$inlined = googleHealthConnectManager;
                }

                /* JADX WARN: Code duplicated, block: B:7:0x0013  */
                /* JADX WARN: Code restructure failed: missing block: B:23:0x009d, code lost:
                
                    if (r8.emit(r2, r0) == r1) goto L24;
                 */
                @Override // kotlinx.coroutines.flow.i
                /*
                    Code decompiled incorrectly, please refer to instructions dump.
                    To view partially-correct add '--show-bad-code' argument
                */
                public final java.lang.Object emit(java.lang.Object r8, wl0.b r9) {
                    /*
                        r7 = this;
                        boolean r0 = r9 instanceof com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2.AnonymousClass2.AnonymousClass1
                        if (r0 == 0) goto L13
                        r0 = r9
                        com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2$1 r0 = (com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2.AnonymousClass2.AnonymousClass1) r0
                        int r1 = r0.label
                        r2 = -2147483648(0xffffffff80000000, float:-0.0)
                        r3 = r1 & r2
                        if (r3 == 0) goto L13
                        int r1 = r1 - r2
                        r0.label = r1
                        goto L18
                    L13:
                        com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2$1 r0 = new com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2$1
                        r0.<init>(r9)
                    L18:
                        java.lang.Object r9 = r0.result
                        kotlin.coroutines.intrinsics.CoroutineSingletons r1 = kotlin.coroutines.intrinsics.CoroutineSingletons.COROUTINE_SUSPENDED
                        int r2 = r0.label
                        r3 = 2
                        r4 = 1
                        r5 = 0
                        if (r2 == 0) goto L54
                        if (r2 == r4) goto L3c
                        if (r2 != r3) goto L34
                        java.lang.Object r7 = r0.L$3
                        kotlinx.coroutines.flow.i r7 = (kotlinx.coroutines.flow.i) r7
                        java.lang.Object r7 = r0.L$1
                        com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2$1 r7 = (com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2.AnonymousClass2.AnonymousClass1) r7
                        kotlin.b.b(r9)
                        goto La0
                    L34:
                        java.lang.IllegalStateException r7 = new java.lang.IllegalStateException
                        java.lang.String r8 = "call to 'resume' before 'invoke' with coroutine"
                        r7.<init>(r8)
                        throw r7
                    L3c:
                        int r7 = r0.I$0
                        java.lang.Object r8 = r0.L$5
                        com.ouraring.ourakit.SyncState r8 = (com.ouraring.ourakit.SyncState) r8
                        java.lang.Object r8 = r0.L$4
                        wl0.b r8 = (wl0.b) r8
                        java.lang.Object r8 = r0.L$3
                        kotlinx.coroutines.flow.i r8 = (kotlinx.coroutines.flow.i) r8
                        java.lang.Object r2 = r0.L$2
                        java.lang.Object r4 = r0.L$1
                        com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2$2$1 r4 = (com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2.AnonymousClass2.AnonymousClass1) r4
                        kotlin.b.b(r9)
                        goto L81
                    L54:
                        kotlin.b.b(r9)
                        kotlinx.coroutines.flow.i r9 = r7.$this_unsafeFlow
                        r2 = r8
                        com.ouraring.ourakit.SyncState r2 = (com.ouraring.ourakit.SyncState) r2
                        com.ouraring.oura.healthconnect.GoogleHealthConnectManager r7 = r7.$this_importSteps$inlined
                        com.ouraring.oura.healthconnect.data.HealthConnectPermissions r7 = r7.getPermissions()
                        r0.L$0 = r5
                        r0.L$1 = r5
                        r0.L$2 = r8
                        r0.L$3 = r9
                        r0.L$4 = r5
                        r0.L$5 = r5
                        r2 = 0
                        r0.I$0 = r2
                        r0.I$1 = r2
                        r0.label = r4
                        java.lang.Object r7 = com.ouraring.oura.healthconnect.data.HealthConnectPermissionsExtKt.hasStepImportPermission(r7, r0)
                        if (r7 != r1) goto L7c
                        goto L9f
                    L7c:
                        r6 = r9
                        r9 = r7
                        r7 = r2
                        r2 = r8
                        r8 = r6
                    L81:
                        java.lang.Boolean r9 = (java.lang.Boolean) r9
                        boolean r9 = r9.booleanValue()
                        if (r9 == 0) goto La0
                        r0.L$0 = r5
                        r0.L$1 = r5
                        r0.L$2 = r5
                        r0.L$3 = r5
                        r0.L$4 = r5
                        r0.L$5 = r5
                        r0.I$0 = r7
                        r0.label = r3
                        java.lang.Object r7 = r8.emit(r2, r0)
                        if (r7 != r1) goto La0
                    L9f:
                        return r1
                    La0:
                        kotlin.Unit r7 = kotlin.Unit.INSTANCE
                        return r7
                    */
                    throw new UnsupportedOperationException("Method not decompiled: com.ouraring.oura.healthconnect.importexport.steps.GoogleHealthConnectManagerStepsImportKt$importSteps$$inlined$filter$2.AnonymousClass2.emit(java.lang.Object, wl0.b):java.lang.Object");
                }
            }

            @Override // kotlinx.coroutines.flow.h
            public Object collect(i iVar, b bVar) {
                Object objCollect = hVar.collect(new AnonymousClass2(iVar, googleHealthConnectManager), bVar);
                return objCollect == CoroutineSingletons.COROUTINE_SUSPENDED ? objCollect : Unit.INSTANCE;
            }
        }, 1)), new AnonymousClass4(null)), googleHealthConnectManager.getAppScope());
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Code duplicated, block: B:7:0x0015  */
    public static final Object saveSteps(GoogleHealthConnectManager googleHealthConnectManager, List<l1> list, b<? super Result<Unit>> bVar) {
        AnonymousClass1 anonymousClass1;
        Object objA;
        if (bVar instanceof AnonymousClass1) {
            anonymousClass1 = (AnonymousClass1) bVar;
            int i11 = anonymousClass1.label;
            if ((i11 & Integer.MIN_VALUE) != 0) {
                anonymousClass1.label = i11 - Integer.MIN_VALUE;
            } else {
                anonymousClass1 = new AnonymousClass1(bVar);
            }
        } else {
            anonymousClass1 = new AnonymousClass1(bVar);
        }
        Object obj = anonymousClass1.result;
        CoroutineSingletons coroutineSingletons = CoroutineSingletons.COROUTINE_SUSPENDED;
        int i12 = anonymousClass1.label;
        try {
            if (i12 == 0) {
                kotlin.b.b(obj);
                ArrayList arrayList = new ArrayList(q.D(list, 10));
                for (l1 l1Var : list) {
                    TimeseriesModels.ImportedSampleSource importedSampleSourceFromPackageName = GoogleHealthConnectPartnersKt.fromPackageName(TimeseriesModels.ImportedSampleSource.INSTANCE, l1Var.f95188f.f97323c.f97317a);
                    long epochMilli = l1Var.f95183a.toEpochMilli();
                    long epochMilli2 = l1Var.f95185c.toEpochMilli();
                    int i13 = (int) l1Var.f95187e;
                    TimeseriesDbImportedStepCount timeseriesDbImportedStepCount = new TimeseriesDbImportedStepCount(epochMilli2, null, null, null, i13 > 65535 ? 65535 : i13, epochMilli, 14, null);
                    timeseriesDbImportedStepCount.setOriginSource(importedSampleSourceFromPackageName);
                    timeseriesDbImportedStepCount.setImportedFrom(TimeseriesModels.ImportedSamplePlatform.GoogleHealthConnect);
                    arrayList.add(timeseriesDbImportedStepCount);
                }
                o assaQueryFactory$healthconnect_release = googleHealthConnectManager.getAssaQueryFactory$healthconnect_release();
                d dVarB = kotlin.jvm.internal.h.f96045a.b(TimeseriesDbImportedStepCount.class);
                anonymousClass1.L$0 = null;
                anonymousClass1.L$1 = null;
                anonymousClass1.L$2 = null;
                anonymousClass1.L$3 = null;
                anonymousClass1.L$4 = null;
                anonymousClass1.L$5 = null;
                anonymousClass1.L$6 = null;
                anonymousClass1.I$0 = 0;
                anonymousClass1.I$1 = 0;
                anonymousClass1.label = 1;
                if (assaQueryFactory$healthconnect_release.r0(arrayList, dVarB, anonymousClass1) == coroutineSingletons) {
                    return coroutineSingletons;
                }
            } else {
                if (i12 != 1) {
                    throw new IllegalStateException("call to 'resume' before 'invoke' with coroutine");
                }
                kotlin.b.b(obj);
            }
            objA = Unit.INSTANCE;
        } catch (Throwable th) {
            objA = kotlin.b.a(th);
        }
        if (!(objA instanceof Result.Failure)) {
            GoogleHealthConnectManager.INSTANCE.logGHC("Steps imported");
        }
        Throwable thA = Result.a(objA);
        if (thA != null) {
            ir0.b bVar2 = Timber.f107120a;
            bVar2.p(GoogleHealthConnectManager.TAG);
            bVar2.f(thA, "Error saving steps", new Object[0]);
        }
        return objA;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final Instant startDateFromLastImport(long j8, long j11) {
        ZoneId zoneIdSystemDefault = ZoneId.systemDefault();
        ZonedDateTime zonedDateTimeAtZone = Instant.now().minusMillis(TimeUnit.DAYS.toMillis(j11)).atZone(zoneIdSystemDefault);
        ZonedDateTime zonedDateTimeAtZone2 = j8 == 0 ? zonedDateTimeAtZone : Instant.ofEpochMilli(j8).atZone(zoneIdSystemDefault);
        if (!zonedDateTimeAtZone2.isBefore(zonedDateTimeAtZone)) {
            zonedDateTimeAtZone = zonedDateTimeAtZone2;
        }
        Instant instant = zonedDateTimeAtZone.toInstant();
        f.k(instant, "toInstant(...)");
        return instant;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final Object syncSteps(GoogleHealthConnectManager googleHealthConnectManager, Instant instant, Instant instant2, b<? super Unit> bVar) throws Throwable {
        Object objR = b0.R(((k) googleHealthConnectManager.getDispatchers()).f42913a, new AnonymousClass2(instant, instant2, googleHealthConnectManager, null), bVar);
        return objR == CoroutineSingletons.COROUTINE_SUSPENDED ? objR : Unit.INSTANCE;
    }

    public static /* synthetic */ Object syncSteps$default(GoogleHealthConnectManager googleHealthConnectManager, Instant instant, Instant instant2, b bVar, int i11, Object obj) {
        if ((i11 & 2) != 0) {
            instant2 = Instant.now();
            f.k(instant2, "now(...)");
        }
        return syncSteps(googleHealthConnectManager, instant, instant2, bVar);
    }
}
