package com.ouraring.oura.activity.realstep.model;

import androidx.compose.foundation.text.o;
import androidx.compose.runtime.d3;
import com.ouraring.pytorch.PyTorchModelType;
import com.ouraring.pytorch.model.data.PyTorchModelInput$Value$Vector$Shape;
import com.yalantis.ucrop.view.CropImageView;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.List;
import kotlin.Metadata;
import kotlin.Pair;
import kotlin.collections.c0;
import kotlin.collections.q;
import kotlin.jvm.functions.Function1;
import kotlin.jvm.internal.f;
import lx.c;
import ni0.e;
import ni0.g;
import oi0.b;
import oi0.d;
import oi0.h;
import oi0.i;
import oi0.j;
import oi0.k;
import oi0.l;
import oi0.m;
import oi0.n;
import oi0.p;
import org.pytorch.IValue;
import pm0.y0;
import tq0.a;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
@Metadata(d1 = {"\u00008\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0010\u0011\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u0007\bÇ\u0002\u0018\u00002\u001a\u0012\u0004\u0012\u00020\u0002\u0012\u0004\u0012\u00020\u0003\u0012\u0004\u0012\u00020\u0004\u0012\u0004\u0012\u00020\u00050\u0001:\u0004\u0002\u0003\u0016\u0017B\t\b\u0002¢\u0006\u0004\b\u0006\u0010\u0007J\u001d\u0010\u000b\u001a\u00020\u00052\f\u0010\n\u001a\b\u0012\u0004\u0012\u00020\t0\bH\u0016¢\u0006\u0004\b\u000b\u0010\fJ\u001b\u0010\u000e\u001a\u000e\u0012\u0004\u0012\u00020\u0002\u0012\u0004\u0012\u00020\u00040\rH\u0016¢\u0006\u0004\b\u000e\u0010\u000fJ\u001b\u0010\u0010\u001a\u000e\u0012\u0004\u0012\u00020\u0005\u0012\u0004\u0012\u00020\u00030\rH\u0016¢\u0006\u0004\b\u0010\u0010\u000fR\u001a\u0010\u0012\u001a\u00020\u00118\u0016X\u0096\u0004¢\u0006\f\n\u0004\b\u0012\u0010\u0013\u001a\u0004\b\u0014\u0010\u0015¨\u0006\u0018"}, d2 = {"Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel;", "Lni0/g;", "Llx/c;", "Llx/e;", "Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel$ModelInput;", "Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel$ModelOutput;", "<init>", "()V", "", "Lorg/pytorch/IValue;", "tuple", "createModelOutput", "([Lorg/pytorch/IValue;)Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel$ModelOutput;", "Lkotlin/Function1;", "mapDomainToModelInput", "()Lkotlin/jvm/functions/Function1;", "mapModelToDomainOutput", "Lcom/ouraring/pytorch/PyTorchModelType$STEP_COUNTER;", "pyTorchModelType", "Lcom/ouraring/pytorch/PyTorchModelType$STEP_COUNTER;", "getPyTorchModelType", "()Lcom/ouraring/pytorch/PyTorchModelType$STEP_COUNTER;", "ModelInput", "ModelOutput", "activity_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
public final class StepCounterPyTorchModel extends g {
    public static final StepCounterPyTorchModel INSTANCE = new StepCounterPyTorchModel();
    private static final PyTorchModelType.STEP_COUNTER pyTorchModelType = PyTorchModelType.STEP_COUNTER.INSTANCE;
    public static final int $stable = 8;

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u0000<\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\r\n\u0002\u0010\u000e\n\u0002\b\u0002\n\u0002\u0010\b\n\u0002\b\u0002\n\u0002\u0010\u0000\n\u0000\n\u0002\u0010\u000b\n\u0002\b\u000b\b\u0087\b\u0018\u00002\u00020\u0001B/\u0012\u0006\u0010\u0003\u001a\u00020\u0002\u0012\u0006\u0010\u0005\u001a\u00020\u0004\u0012\u0006\u0010\u0006\u001a\u00020\u0002\u0012\u0006\u0010\u0007\u001a\u00020\u0004\u0012\u0006\u0010\t\u001a\u00020\b¢\u0006\u0004\b\n\u0010\u000bJ\u0010\u0010\f\u001a\u00020\u0002HÆ\u0003¢\u0006\u0004\b\f\u0010\rJ\u0010\u0010\u000e\u001a\u00020\u0004HÆ\u0003¢\u0006\u0004\b\u000e\u0010\u000fJ\u0010\u0010\u0010\u001a\u00020\u0002HÆ\u0003¢\u0006\u0004\b\u0010\u0010\rJ\u0010\u0010\u0011\u001a\u00020\u0004HÆ\u0003¢\u0006\u0004\b\u0011\u0010\u000fJ\u0010\u0010\u0012\u001a\u00020\bHÆ\u0003¢\u0006\u0004\b\u0012\u0010\u0013JB\u0010\u0014\u001a\u00020\u00002\b\b\u0002\u0010\u0003\u001a\u00020\u00022\b\b\u0002\u0010\u0005\u001a\u00020\u00042\b\b\u0002\u0010\u0006\u001a\u00020\u00022\b\b\u0002\u0010\u0007\u001a\u00020\u00042\b\b\u0002\u0010\t\u001a\u00020\bHÆ\u0001¢\u0006\u0004\b\u0014\u0010\u0015J\u0010\u0010\u0017\u001a\u00020\u0016HÖ\u0001¢\u0006\u0004\b\u0017\u0010\u0018J\u0010\u0010\u001a\u001a\u00020\u0019HÖ\u0001¢\u0006\u0004\b\u001a\u0010\u001bJ\u001a\u0010\u001f\u001a\u00020\u001e2\b\u0010\u001d\u001a\u0004\u0018\u00010\u001cHÖ\u0003¢\u0006\u0004\b\u001f\u0010 R\u0017\u0010\u0003\u001a\u00020\u00028\u0006¢\u0006\f\n\u0004\b\u0003\u0010!\u001a\u0004\b\"\u0010\rR\u0017\u0010\u0005\u001a\u00020\u00048\u0006¢\u0006\f\n\u0004\b\u0005\u0010#\u001a\u0004\b$\u0010\u000fR\u0017\u0010\u0006\u001a\u00020\u00028\u0006¢\u0006\f\n\u0004\b\u0006\u0010!\u001a\u0004\b%\u0010\rR\u0017\u0010\u0007\u001a\u00020\u00048\u0006¢\u0006\f\n\u0004\b\u0007\u0010#\u001a\u0004\b&\u0010\u000fR\u0017\u0010\t\u001a\u00020\b8\u0006¢\u0006\f\n\u0004\b\t\u0010'\u001a\u0004\b(\u0010\u0013¨\u0006)"}, d2 = {"Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel$ModelInput;", "Lni0/e;", "Loi0/b;", "stepMotionTimestamps", "Loi0/d;", "stepMotionValues", "motionTimestamps", "motionValues", "Loi0/h;", "interval", "<init>", "(Loi0/b;Loi0/d;Loi0/b;Loi0/d;Loi0/h;)V", "component1", "()Loi0/b;", "component2", "()Loi0/d;", "component3", "component4", "component5", "()Loi0/h;", "copy", "(Loi0/b;Loi0/d;Loi0/b;Loi0/d;Loi0/h;)Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel$ModelInput;", "", "toString", "()Ljava/lang/String;", "", "hashCode", "()I", "", "other", "", "equals", "(Ljava/lang/Object;)Z", "Loi0/b;", "getStepMotionTimestamps", "Loi0/d;", "getStepMotionValues", "getMotionTimestamps", "getMotionValues", "Loi0/h;", "getInterval", "activity_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public static final /* data */ class ModelInput implements e {
        public static final int $stable = 8;
        private final h interval;
        private final b motionTimestamps;
        private final d motionValues;
        private final b stepMotionTimestamps;
        private final d stepMotionValues;

        public ModelInput(b stepMotionTimestamps, d stepMotionValues, b motionTimestamps, d motionValues, h interval) {
            f.l(stepMotionTimestamps, "stepMotionTimestamps");
            f.l(stepMotionValues, "stepMotionValues");
            f.l(motionTimestamps, "motionTimestamps");
            f.l(motionValues, "motionValues");
            f.l(interval, "interval");
            this.stepMotionTimestamps = stepMotionTimestamps;
            this.stepMotionValues = stepMotionValues;
            this.motionTimestamps = motionTimestamps;
            this.motionValues = motionValues;
            this.interval = interval;
        }

        public static /* synthetic */ ModelInput copy$default(ModelInput modelInput, b bVar, d dVar, b bVar2, d dVar2, h hVar, int i11, Object obj) {
            if ((i11 & 1) != 0) {
                bVar = modelInput.stepMotionTimestamps;
            }
            if ((i11 & 2) != 0) {
                dVar = modelInput.stepMotionValues;
            }
            if ((i11 & 4) != 0) {
                bVar2 = modelInput.motionTimestamps;
            }
            if ((i11 & 8) != 0) {
                dVar2 = modelInput.motionValues;
            }
            if ((i11 & 16) != 0) {
                hVar = modelInput.interval;
            }
            h hVar2 = hVar;
            b bVar3 = bVar2;
            return modelInput.copy(bVar, dVar, bVar3, dVar2, hVar2);
        }

        /* JADX INFO: renamed from: component1, reason: from getter */
        public final b getStepMotionTimestamps() {
            return this.stepMotionTimestamps;
        }

        /* JADX INFO: renamed from: component2, reason: from getter */
        public final d getStepMotionValues() {
            return this.stepMotionValues;
        }

        /* JADX INFO: renamed from: component3, reason: from getter */
        public final b getMotionTimestamps() {
            return this.motionTimestamps;
        }

        /* JADX INFO: renamed from: component4, reason: from getter */
        public final d getMotionValues() {
            return this.motionValues;
        }

        /* JADX INFO: renamed from: component5, reason: from getter */
        public final h getInterval() {
            return this.interval;
        }

        public final ModelInput copy(b stepMotionTimestamps, d stepMotionValues, b motionTimestamps, d motionValues, h interval) {
            f.l(stepMotionTimestamps, "stepMotionTimestamps");
            f.l(stepMotionValues, "stepMotionValues");
            f.l(motionTimestamps, "motionTimestamps");
            f.l(motionValues, "motionValues");
            f.l(interval, "interval");
            return new ModelInput(stepMotionTimestamps, stepMotionValues, motionTimestamps, motionValues, interval);
        }

        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof ModelInput)) {
                return false;
            }
            ModelInput modelInput = (ModelInput) other;
            return f.g(this.stepMotionTimestamps, modelInput.stepMotionTimestamps) && f.g(this.stepMotionValues, modelInput.stepMotionValues) && f.g(this.motionTimestamps, modelInput.motionTimestamps) && f.g(this.motionValues, modelInput.motionValues) && f.g(this.interval, modelInput.interval);
        }

        public final h getInterval() {
            return this.interval;
        }

        public final b getMotionTimestamps() {
            return this.motionTimestamps;
        }

        public final d getMotionValues() {
            return this.motionValues;
        }

        public final b getStepMotionTimestamps() {
            return this.stepMotionTimestamps;
        }

        public final d getStepMotionValues() {
            return this.stepMotionValues;
        }

        public int hashCode() {
            return this.interval.hashCode() + a.c(this.motionValues, o.d(a.c(this.stepMotionValues, this.stepMotionTimestamps.f101318a.hashCode() * 31, 31), 31, this.motionTimestamps.f101318a), 31);
        }

        public String toString() {
            return "ModelInput(stepMotionTimestamps=" + this.stepMotionTimestamps + ", stepMotionValues=" + this.stepMotionValues + ", motionTimestamps=" + this.motionTimestamps + ", motionValues=" + this.motionValues + ", interval=" + this.interval + ")";
        }
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u00004\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\t\n\u0002\u0010\u000e\n\u0002\b\u0002\n\u0002\u0010\b\n\u0002\b\u0002\n\u0002\u0010\u0000\n\u0000\n\u0002\u0010\u000b\n\u0002\b\u0007\b\u0087\b\u0018\u00002\u00020\u0001B\u0017\u0012\u0006\u0010\u0003\u001a\u00020\u0002\u0012\u0006\u0010\u0005\u001a\u00020\u0004¢\u0006\u0004\b\u0006\u0010\u0007J\u0010\u0010\b\u001a\u00020\u0002HÆ\u0003¢\u0006\u0004\b\b\u0010\tJ\u0010\u0010\n\u001a\u00020\u0004HÆ\u0003¢\u0006\u0004\b\n\u0010\u000bJ$\u0010\f\u001a\u00020\u00002\b\b\u0002\u0010\u0003\u001a\u00020\u00022\b\b\u0002\u0010\u0005\u001a\u00020\u0004HÆ\u0001¢\u0006\u0004\b\f\u0010\rJ\u0010\u0010\u000f\u001a\u00020\u000eHÖ\u0001¢\u0006\u0004\b\u000f\u0010\u0010J\u0010\u0010\u0012\u001a\u00020\u0011HÖ\u0001¢\u0006\u0004\b\u0012\u0010\u0013J\u001a\u0010\u0017\u001a\u00020\u00162\b\u0010\u0015\u001a\u0004\u0018\u00010\u0014HÖ\u0003¢\u0006\u0004\b\u0017\u0010\u0018R\u0017\u0010\u0003\u001a\u00020\u00028\u0006¢\u0006\f\n\u0004\b\u0003\u0010\u0019\u001a\u0004\b\u001a\u0010\tR\u0017\u0010\u0005\u001a\u00020\u00048\u0006¢\u0006\f\n\u0004\b\u0005\u0010\u001b\u001a\u0004\b\u001c\u0010\u000b¨\u0006\u001d"}, d2 = {"Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel$ModelOutput;", "Lni0/f;", "Loi0/j;", "timestamps", "Loi0/o;", "steps", "<init>", "(Loi0/j;Loi0/o;)V", "component1", "()Loi0/j;", "component2", "()Loi0/o;", "copy", "(Loi0/j;Loi0/o;)Lcom/ouraring/oura/activity/realstep/model/StepCounterPyTorchModel$ModelOutput;", "", "toString", "()Ljava/lang/String;", "", "hashCode", "()I", "", "other", "", "equals", "(Ljava/lang/Object;)Z", "Loi0/j;", "getTimestamps", "Loi0/o;", "getSteps", "activity_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public static final /* data */ class ModelOutput implements ni0.f {
        public static final int $stable = 8;
        private final oi0.o steps;
        private final j timestamps;

        public ModelOutput(j timestamps, oi0.o steps) {
            f.l(timestamps, "timestamps");
            f.l(steps, "steps");
            this.timestamps = timestamps;
            this.steps = steps;
        }

        public static /* synthetic */ ModelOutput copy$default(ModelOutput modelOutput, j jVar, oi0.o oVar, int i11, Object obj) {
            if ((i11 & 1) != 0) {
                jVar = modelOutput.timestamps;
            }
            if ((i11 & 2) != 0) {
                oVar = modelOutput.steps;
            }
            return modelOutput.copy(jVar, oVar);
        }

        /* JADX INFO: renamed from: component1, reason: from getter */
        public final j getTimestamps() {
            return this.timestamps;
        }

        /* JADX INFO: renamed from: component2, reason: from getter */
        public final oi0.o getSteps() {
            return this.steps;
        }

        public final ModelOutput copy(j timestamps, oi0.o steps) {
            f.l(timestamps, "timestamps");
            f.l(steps, "steps");
            return new ModelOutput(timestamps, steps);
        }

        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof ModelOutput)) {
                return false;
            }
            ModelOutput modelOutput = (ModelOutput) other;
            return f.g(this.timestamps, modelOutput.timestamps) && f.g(this.steps, modelOutput.steps);
        }

        public final oi0.o getSteps() {
            return this.steps;
        }

        public final j getTimestamps() {
            return this.timestamps;
        }

        public int hashCode() {
            return this.steps.f101334a.hashCode() + (this.timestamps.f101330a.hashCode() * 31);
        }

        public String toString() {
            return "ModelOutput(timestamps=" + this.timestamps + ", steps=" + this.steps + ")";
        }
    }

    private StepCounterPyTorchModel() {
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final ModelInput mapDomainToModelInput$lambda$0(c input) {
        f.l(input, "input");
        ArrayList arrayList = input.f98278b;
        ArrayList arrayList2 = input.f98277a;
        ArrayList arrayList3 = new ArrayList(q.D(arrayList2, 10));
        Iterator it = arrayList2.iterator();
        while (it.hasNext()) {
            arrayList3.add(Long.valueOf(mapDomainToModelInput$lambda$0$0((lx.b) it.next())));
        }
        b bVar = new b(arrayList3);
        ArrayList arrayList4 = new ArrayList(q.D(arrayList2, 10));
        Iterator it2 = arrayList2.iterator();
        while (it2.hasNext()) {
            arrayList4.add(mapDomainToModelInput$lambda$0$1((lx.b) it2.next()));
        }
        d dVar = new d(arrayList4, 0);
        ArrayList arrayList5 = new ArrayList(q.D(arrayList, 10));
        Iterator it3 = arrayList.iterator();
        while (it3.hasNext()) {
            arrayList5.add(Long.valueOf(mapDomainToModelInput$lambda$0$2((lx.a) it3.next())));
        }
        b bVar2 = new b(arrayList5);
        ArrayList arrayList6 = new ArrayList(q.D(arrayList, 10));
        Iterator it4 = arrayList.iterator();
        while (it4.hasNext()) {
            arrayList6.add(mapDomainToModelInput$lambda$0$3((lx.a) it4.next()));
        }
        return new ModelInput(bVar, dVar, bVar2, new d(arrayList6, 0), i.r(c0.n(Float.valueOf(input.f98279c)), PyTorchModelInput$Value$Vector$Shape.Vector));
    }

    private static final long mapDomainToModelInput$lambda$0$0(lx.b it) {
        f.l(it, "it");
        return it.f98267a;
    }

    private static final List mapDomainToModelInput$lambda$0$1(lx.b it) {
        f.l(it, "it");
        return c0.o(Float.valueOf(it.f98268b), Float.valueOf(it.f98269c), Float.valueOf(it.f98270d), Float.valueOf(it.f98271e), Float.valueOf(it.f98272f), Float.valueOf(it.f98273g), Float.valueOf(it.f98274h), Float.valueOf(it.f98275i), Float.valueOf(it.f98276j), Float.valueOf(it.k), Float.valueOf(it.l));
    }

    private static final long mapDomainToModelInput$lambda$0$2(lx.a it) {
        f.l(it, "it");
        return it.f98258a;
    }

    private static final List mapDomainToModelInput$lambda$0$3(lx.a it) {
        f.l(it, "it");
        return c0.o(Float.valueOf(it.f98259b), Float.valueOf(it.f98260c), Float.valueOf(it.f98261d), Float.valueOf(it.f98262e), Float.valueOf(it.f98263f), Float.valueOf(it.f98264g ? 1.0f : CropImageView.DEFAULT_ASPECT_RATIO), Float.valueOf(it.f98265h), Float.valueOf(it.f98266i));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final lx.e mapModelToDomainOutput$lambda$0(ModelOutput modelOutput) {
        f.l(modelOutput, "modelOutput");
        j timestamps = modelOutput.getTimestamps();
        lp.a aVar = new lp.a(7);
        f.l(timestamps, "<this>");
        List listZ = p.z(timestamps.f101330a, 2, new d3(11, aVar), new m70.a(19));
        List listR = p.r(modelOutput.getSteps());
        Iterator it = listZ.iterator();
        Iterator it2 = listR.iterator();
        ArrayList arrayList = new ArrayList(Math.min(q.D(listZ, 10), q.D(listR, 10)));
        while (it.hasNext() && it2.hasNext()) {
            Object next = it.next();
            Pair pair = (Pair) next;
            arrayList.add(new lx.d(((Number) pair.getFirst()).longValue(), ((Number) pair.getSecond()).longValue(), ((Number) it2.next()).floatValue()));
        }
        return new lx.e(arrayList);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final Pair mapModelToDomainOutput$lambda$0$0(List timestamps) {
        f.l(timestamps, "timestamps");
        return new Pair(timestamps.get(0), timestamps.get(1));
    }

    @Override // ni0.g
    public Function1<c, ModelInput> mapDomainToModelInput() {
        return new lp.a(5);
    }

    @Override // ni0.g
    public Function1<ModelOutput, lx.e> mapModelToDomainOutput() {
        return new lp.a(6);
    }

    @Override // ni0.g
    public ModelOutput createModelOutput(IValue[] tuple) {
        l mVar;
        f.l(tuple, "tuple");
        kotlin.jvm.internal.i iVar = kotlin.jvm.internal.h.f96045a;
        mm0.g gVarJ = m0.f.J(iVar.b(ModelOutput.class));
        if (gVarJ == null) {
            throw new IllegalArgumentException(a.p("Model.Output primary constructor cannot be null (", iVar.b(ModelOutput.class).A(), ")").toString());
        }
        List parameters = gVarJ.getParameters();
        ArrayList arrayList = new ArrayList(q.D(parameters, 10));
        int i11 = 0;
        for (Object obj : parameters) {
            int i12 = i11 + 1;
            if (i11 < 0) {
                c0.B();
                throw null;
            }
            y0 y0Var = (y0) ((mm0.p) obj);
            mm0.e eVarC = y0Var.e().c();
            kotlin.jvm.internal.i iVar2 = kotlin.jvm.internal.h.f96045a;
            if (f.g(eVarC, iVar2.b(k.class))) {
                mVar = new k(tuple[i11]);
            } else if (f.g(eVarC, iVar2.b(j.class))) {
                mVar = new j(tuple[i11]);
            } else if (f.g(eVarC, iVar2.b(n.class))) {
                mVar = new n(tuple[i11]);
            } else if (f.g(eVarC, iVar2.b(oi0.o.class))) {
                mVar = new oi0.o(tuple[i11]);
            } else {
                if (!f.g(eVarC, iVar2.b(m.class))) {
                    throw new IllegalArgumentException(a.u("Unsupported parameter type: ", y0Var.e()));
                }
                mVar = new m(tuple[i11]);
            }
            arrayList.add(mVar);
            i11 = i12;
        }
        l[] lVarArr = (l[]) arrayList.toArray(new l[0]);
        return (ModelOutput) ((ni0.f) gVarJ.call(Arrays.copyOf(lVarArr, lVarArr.length)));
    }

    @Override // ni0.g
    public PyTorchModelType.STEP_COUNTER getPyTorchModelType() {
        return pyTorchModelType;
    }
}
