package com.ouraring.oura.activity.realstep.model;

import ap0.v;
import com.ouraring.pytorch.PyTorchModelType;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.List;
import kotlin.Metadata;
import kotlin.collections.c0;
import kotlin.collections.p;
import kotlin.collections.q;
import kotlin.jvm.functions.Function1;
import kotlin.jvm.internal.f;
import kotlin.jvm.internal.h;
import lp.a;
import lx.i;
import lx.j;
import ni0.e;
import ni0.g;
import oi0.b;
import oi0.d;
import oi0.k;
import oi0.l;
import oi0.m;
import oi0.n;
import oi0.o;
import org.pytorch.IValue;
import pm0.y0;
import timber.log.Timber;

/* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
/* JADX INFO: loaded from: classes4.dex */
@Metadata(d1 = {"\u00008\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\b\u0002\n\u0002\u0010\u0011\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u0003\n\u0002\u0018\u0002\n\u0002\b\u0007\bÇ\u0002\u0018\u00002\u001a\u0012\u0004\u0012\u00020\u0002\u0012\u0004\u0012\u00020\u0003\u0012\u0004\u0012\u00020\u0004\u0012\u0004\u0012\u00020\u00050\u0001:\u0004\u0002\u0003\u0016\u0017B\t\b\u0002¢\u0006\u0004\b\u0006\u0010\u0007J\u001d\u0010\u000b\u001a\u00020\u00052\f\u0010\n\u001a\b\u0012\u0004\u0012\u00020\t0\bH\u0016¢\u0006\u0004\b\u000b\u0010\fJ\u001b\u0010\u000e\u001a\u000e\u0012\u0004\u0012\u00020\u0002\u0012\u0004\u0012\u00020\u00040\rH\u0016¢\u0006\u0004\b\u000e\u0010\u000fJ\u001b\u0010\u0010\u001a\u000e\u0012\u0004\u0012\u00020\u0005\u0012\u0004\u0012\u00020\u00030\rH\u0016¢\u0006\u0004\b\u0010\u0010\u000fR\u001a\u0010\u0012\u001a\u00020\u00118\u0016X\u0096\u0004¢\u0006\f\n\u0004\b\u0012\u0010\u0013\u001a\u0004\b\u0014\u0010\u0015¨\u0006\u0018"}, d2 = {"Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel;", "Lni0/g;", "Llx/i;", "Llx/k;", "Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel$ModelInput;", "Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel$ModelOutput;", "<init>", "()V", "", "Lorg/pytorch/IValue;", "tuple", "createModelOutput", "([Lorg/pytorch/IValue;)Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel$ModelOutput;", "Lkotlin/Function1;", "mapDomainToModelInput", "()Lkotlin/jvm/functions/Function1;", "mapModelToDomainOutput", "Lcom/ouraring/pytorch/PyTorchModelType$STEPS_MOTION_DECODER;", "pyTorchModelType", "Lcom/ouraring/pytorch/PyTorchModelType$STEPS_MOTION_DECODER;", "getPyTorchModelType", "()Lcom/ouraring/pytorch/PyTorchModelType$STEPS_MOTION_DECODER;", "ModelInput", "ModelOutput", "activity_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
public final class StepMotionDecoderPyTorchModel extends g {
    public static final StepMotionDecoderPyTorchModel INSTANCE = new StepMotionDecoderPyTorchModel();
    private static final PyTorchModelType.STEPS_MOTION_DECODER pyTorchModelType = PyTorchModelType.STEPS_MOTION_DECODER.INSTANCE;
    public static final int $stable = 8;

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u00004\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\t\n\u0002\u0010\u000e\n\u0002\b\u0002\n\u0002\u0010\b\n\u0002\b\u0002\n\u0002\u0010\u0000\n\u0000\n\u0002\u0010\u000b\n\u0002\b\u0007\b\u0087\b\u0018\u00002\u00020\u0001B\u0017\u0012\u0006\u0010\u0003\u001a\u00020\u0002\u0012\u0006\u0010\u0005\u001a\u00020\u0004¢\u0006\u0004\b\u0006\u0010\u0007J\u0010\u0010\b\u001a\u00020\u0002HÆ\u0003¢\u0006\u0004\b\b\u0010\tJ\u0010\u0010\n\u001a\u00020\u0004HÆ\u0003¢\u0006\u0004\b\n\u0010\u000bJ$\u0010\f\u001a\u00020\u00002\b\b\u0002\u0010\u0003\u001a\u00020\u00022\b\b\u0002\u0010\u0005\u001a\u00020\u0004HÆ\u0001¢\u0006\u0004\b\f\u0010\rJ\u0010\u0010\u000f\u001a\u00020\u000eHÖ\u0001¢\u0006\u0004\b\u000f\u0010\u0010J\u0010\u0010\u0012\u001a\u00020\u0011HÖ\u0001¢\u0006\u0004\b\u0012\u0010\u0013J\u001a\u0010\u0017\u001a\u00020\u00162\b\u0010\u0015\u001a\u0004\u0018\u00010\u0014HÖ\u0003¢\u0006\u0004\b\u0017\u0010\u0018R\u0017\u0010\u0003\u001a\u00020\u00028\u0006¢\u0006\f\n\u0004\b\u0003\u0010\u0019\u001a\u0004\b\u001a\u0010\tR\u0017\u0010\u0005\u001a\u00020\u00048\u0006¢\u0006\f\n\u0004\b\u0005\u0010\u001b\u001a\u0004\b\u001c\u0010\u000b¨\u0006\u001d"}, d2 = {"Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel$ModelInput;", "Lni0/e;", "Loi0/b;", "timestamps", "Loi0/d;", "values", "<init>", "(Loi0/b;Loi0/d;)V", "component1", "()Loi0/b;", "component2", "()Loi0/d;", "copy", "(Loi0/b;Loi0/d;)Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel$ModelInput;", "", "toString", "()Ljava/lang/String;", "", "hashCode", "()I", "", "other", "", "equals", "(Ljava/lang/Object;)Z", "Loi0/b;", "getTimestamps", "Loi0/d;", "getValues", "activity_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public static final /* data */ class ModelInput implements e {
        public static final int $stable = 8;
        private final b timestamps;
        private final d values;

        public ModelInput(b timestamps, d values) {
            f.l(timestamps, "timestamps");
            f.l(values, "values");
            this.timestamps = timestamps;
            this.values = values;
        }

        public static /* synthetic */ ModelInput copy$default(ModelInput modelInput, b bVar, d dVar, int i11, Object obj) {
            if ((i11 & 1) != 0) {
                bVar = modelInput.timestamps;
            }
            if ((i11 & 2) != 0) {
                dVar = modelInput.values;
            }
            return modelInput.copy(bVar, dVar);
        }

        /* JADX INFO: renamed from: component1, reason: from getter */
        public final b getTimestamps() {
            return this.timestamps;
        }

        /* JADX INFO: renamed from: component2, reason: from getter */
        public final d getValues() {
            return this.values;
        }

        public final ModelInput copy(b timestamps, d values) {
            f.l(timestamps, "timestamps");
            f.l(values, "values");
            return new ModelInput(timestamps, values);
        }

        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof ModelInput)) {
                return false;
            }
            ModelInput modelInput = (ModelInput) other;
            return f.g(this.timestamps, modelInput.timestamps) && f.g(this.values, modelInput.values);
        }

        public final b getTimestamps() {
            return this.timestamps;
        }

        public final d getValues() {
            return this.values;
        }

        public int hashCode() {
            return this.values.hashCode() + (this.timestamps.f101318a.hashCode() * 31);
        }

        public String toString() {
            return "ModelInput(timestamps=" + this.timestamps + ", values=" + this.values + ")";
        }
    }

    /* JADX INFO: compiled from: r8-map-id-053e860d7a299962d76793623dfa565eaf7f9ecea014a68c1af093928e5a1f24 */
    @Metadata(d1 = {"\u00004\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0002\u0018\u0002\n\u0000\n\u0002\u0018\u0002\n\u0002\b\t\n\u0002\u0010\u000e\n\u0002\b\u0002\n\u0002\u0010\b\n\u0002\b\u0002\n\u0002\u0010\u0000\n\u0000\n\u0002\u0010\u000b\n\u0002\b\u0007\b\u0087\b\u0018\u00002\u00020\u0001B\u0017\u0012\u0006\u0010\u0003\u001a\u00020\u0002\u0012\u0006\u0010\u0005\u001a\u00020\u0004¢\u0006\u0004\b\u0006\u0010\u0007J\u0010\u0010\b\u001a\u00020\u0002HÆ\u0003¢\u0006\u0004\b\b\u0010\tJ\u0010\u0010\n\u001a\u00020\u0004HÆ\u0003¢\u0006\u0004\b\n\u0010\u000bJ$\u0010\f\u001a\u00020\u00002\b\b\u0002\u0010\u0003\u001a\u00020\u00022\b\b\u0002\u0010\u0005\u001a\u00020\u0004HÆ\u0001¢\u0006\u0004\b\f\u0010\rJ\u0010\u0010\u000f\u001a\u00020\u000eHÖ\u0001¢\u0006\u0004\b\u000f\u0010\u0010J\u0010\u0010\u0012\u001a\u00020\u0011HÖ\u0001¢\u0006\u0004\b\u0012\u0010\u0013J\u001a\u0010\u0017\u001a\u00020\u00162\b\u0010\u0015\u001a\u0004\u0018\u00010\u0014HÖ\u0003¢\u0006\u0004\b\u0017\u0010\u0018R\u0017\u0010\u0003\u001a\u00020\u00028\u0006¢\u0006\f\n\u0004\b\u0003\u0010\u0019\u001a\u0004\b\u001a\u0010\tR\u0017\u0010\u0005\u001a\u00020\u00048\u0006¢\u0006\f\n\u0004\b\u0005\u0010\u001b\u001a\u0004\b\u001c\u0010\u000b¨\u0006\u001d"}, d2 = {"Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel$ModelOutput;", "Lni0/f;", "Loi0/k;", "timestamps", "Loi0/m;", "values", "<init>", "(Loi0/k;Loi0/m;)V", "component1", "()Loi0/k;", "component2", "()Loi0/m;", "copy", "(Loi0/k;Loi0/m;)Lcom/ouraring/oura/activity/realstep/model/StepMotionDecoderPyTorchModel$ModelOutput;", "", "toString", "()Ljava/lang/String;", "", "hashCode", "()I", "", "other", "", "equals", "(Ljava/lang/Object;)Z", "Loi0/k;", "getTimestamps", "Loi0/m;", "getValues", "activity_release"}, k = 1, mv = {2, 2, 0}, xi = 48)
    public static final /* data */ class ModelOutput implements ni0.f {
        public static final int $stable = 8;
        private final k timestamps;
        private final m values;

        public ModelOutput(k timestamps, m values) {
            f.l(timestamps, "timestamps");
            f.l(values, "values");
            this.timestamps = timestamps;
            this.values = values;
        }

        public static /* synthetic */ ModelOutput copy$default(ModelOutput modelOutput, k kVar, m mVar, int i11, Object obj) {
            if ((i11 & 1) != 0) {
                kVar = modelOutput.timestamps;
            }
            if ((i11 & 2) != 0) {
                mVar = modelOutput.values;
            }
            return modelOutput.copy(kVar, mVar);
        }

        /* JADX INFO: renamed from: component1, reason: from getter */
        public final k getTimestamps() {
            return this.timestamps;
        }

        /* JADX INFO: renamed from: component2, reason: from getter */
        public final m getValues() {
            return this.values;
        }

        public final ModelOutput copy(k timestamps, m values) {
            f.l(timestamps, "timestamps");
            f.l(values, "values");
            return new ModelOutput(timestamps, values);
        }

        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof ModelOutput)) {
                return false;
            }
            ModelOutput modelOutput = (ModelOutput) other;
            return f.g(this.timestamps, modelOutput.timestamps) && f.g(this.values, modelOutput.values);
        }

        public final k getTimestamps() {
            return this.timestamps;
        }

        public final m getValues() {
            return this.values;
        }

        public int hashCode() {
            return this.values.f101332a.hashCode() + (this.timestamps.f101331a.hashCode() * 31);
        }

        public String toString() {
            return "ModelOutput(timestamps=" + this.timestamps + ", values=" + this.values + ")";
        }
    }

    private StepMotionDecoderPyTorchModel() {
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final ModelInput mapDomainToModelInput$lambda$0(i input) {
        f.l(input, "input");
        ArrayList arrayList = input.f98300a;
        ArrayList arrayList2 = new ArrayList(q.D(arrayList, 10));
        Iterator it = arrayList.iterator();
        while (it.hasNext()) {
            arrayList2.add(Long.valueOf(mapDomainToModelInput$lambda$0$0((lx.g) it.next())));
        }
        b bVar = new b(arrayList2);
        ArrayList arrayList3 = new ArrayList(q.D(arrayList, 10));
        Iterator it2 = arrayList.iterator();
        while (it2.hasNext()) {
            arrayList3.add(mapDomainToModelInput$lambda$0$1((lx.g) it2.next()));
        }
        return new ModelInput(bVar, new d(arrayList3, 0));
    }

    private static final long mapDomainToModelInput$lambda$0$0(lx.g it) {
        f.l(it, "it");
        return it.f98287a;
    }

    private static final List mapDomainToModelInput$lambda$0$1(lx.g it) {
        f.l(it, "it");
        lx.f fVar = it.f98288b;
        return p.H0(pi.b.P(it.f98291e), p.H0(pi.b.P(it.f98290d), p.H0(pi.b.P(it.f98289c), c0.o(Float.valueOf(fVar.f98284a), Float.valueOf(fVar.f98285b), Float.valueOf(fVar.f98286c)))));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static final lx.k mapModelToDomainOutput$lambda$0(ModelOutput modelOutput) {
        f.l(modelOutput, "modelOutput");
        List listQ = oi0.p.q(modelOutput.getTimestamps());
        List listD = oi0.p.D(modelOutput.getValues(), 11, new v(listQ, 7));
        ArrayList arrayList = new ArrayList();
        for (Object obj : listD) {
            if (((j) obj).f98301a != 0) {
                arrayList.add(obj);
            }
        }
        if (listQ.size() != arrayList.size()) {
            Timber.f107120a.e(new IllegalStateException(a3.e.q("StepMotionDecoderPyTorchModel: timestamps size (", ") != entries size (", listQ.size(), arrayList.size(), ")")));
        }
        return new lx.k(arrayList);
    }

    @Override // ni0.g
    public Function1<i, ModelInput> mapDomainToModelInput() {
        return new a(9);
    }

    @Override // ni0.g
    public Function1<ModelOutput, lx.k> mapModelToDomainOutput() {
        return new a(8);
    }

    @Override // ni0.g
    public ModelOutput createModelOutput(IValue[] tuple) {
        l mVar;
        f.l(tuple, "tuple");
        kotlin.jvm.internal.i iVar = h.f96045a;
        mm0.g gVarJ = m0.f.J(iVar.b(ModelOutput.class));
        if (gVarJ == null) {
            throw new IllegalArgumentException(tq0.a.p("Model.Output primary constructor cannot be null (", iVar.b(ModelOutput.class).A(), ")").toString());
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
            kotlin.jvm.internal.i iVar2 = h.f96045a;
            if (f.g(eVarC, iVar2.b(k.class))) {
                mVar = new k(tuple[i11]);
            } else if (f.g(eVarC, iVar2.b(oi0.j.class))) {
                mVar = new oi0.j(tuple[i11]);
            } else if (f.g(eVarC, iVar2.b(n.class))) {
                mVar = new n(tuple[i11]);
            } else if (f.g(eVarC, iVar2.b(o.class))) {
                mVar = new o(tuple[i11]);
            } else {
                if (!f.g(eVarC, iVar2.b(m.class))) {
                    throw new IllegalArgumentException(tq0.a.u("Unsupported parameter type: ", y0Var.e()));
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
    public PyTorchModelType.STEPS_MOTION_DECODER getPyTorchModelType() {
        return pyTorchModelType;
    }
}
