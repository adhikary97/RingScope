; nexus::ecore::actinfo_get_5_min_class(s_actinfo_state_t*, uint16 blockIndex)
; libecore.so @0x43d98 — Erzeuger von Ouras class_5_min
; r1 = Blockindex; r6 = r1*5 (Minutenoffset), verglichen gegen 0x59c = 1436
0x043d98: push     {r4, r5, r6, r7, lr}
0x043d9a: add      r7, sp, #0xc
0x043d9c: push.w   {r8, sb, sl, fp}
0x043da0: sub      sp, #0x24
0x043da2: ldr      r2, [pc, #0x1ac]   ; =0x85c90(547984)  @0x43f50
0x043da4: add.w    r6, r1, r1, lsl #2
0x043da8: add      r2, pc
0x043daa: uxth     r1, r6
0x043dac: ldr      r2, [r2]
0x043dae: ldr      r2, [r2]
0x043db0: str      r2, [sp, #0x20]
0x043db2: movw     r2, #0x59c
0x043db6: cmp      r1, r2
0x043db8: bhs.w    #0x43f28
0x043dbc: cmp      r0, #0
0x043dbe: beq.w    #0x43f3c
0x043dc2: vmov.i32 q8, #0
0x043dc6: add      r0, sp, #8
0x043dc8: movs     r4, #0
0x043dca: movs     r2, #0
0x043dcc: movs     r3, #0
0x043dce: movs     r5, #0
0x043dd0: vst1.64  {d16, d17}, [r0]!
0x043dd4: str      r4, [r0]
0x043dd6: lsrs     r0, r1, #3
0x043dd8: cmp      r0, #0xb2
0x043dda: mov.w    r1, #0
0x043dde: mov.w    r0, #0
0x043de2: bhi      #0x43eae
0x043de4: ldr      r0, [pc, #0x16c]   ; =0x8d4de(578782)  @0x43f54
0x043de6: mov.w    sb, #0
0x043dea: movw     r8, #0x5a2
0x043dee: add      r0, pc
0x043df0: uxtah    r5, r0, r6
0x043df4: ldr      r6, [pc, #0x160]   ; =0x8e01a(581658)  @0x43f58
0x043df6: add      r6, pc
0x043df8: ldrb     r0, [r6]
0x043dfa: smlabb   r0, r0, r8, r5
0x043dfe: ldrb.w   r0, [r0, sb]
0x043e02: cmp      r0, #1
0x043e04: it       eq
0x043e06: moveq    r0, #0xc
0x043e08: blx      #0xc4d20
0x043e0c: str      r0, [sp, #4]
0x043e0e: ldrb     r0, [r6]
0x043e10: smlabb   r0, r0, r8, r5
0x043e14: ldrb.w   r0, [r0, sb]
0x043e18: cmp      r0, #1
0x043e1a: it       eq
0x043e1c: moveq    r0, #0xc
0x043e1e: blx      #0xc4d20
0x043e22: mov      fp, r0
0x043e24: ldrb     r0, [r6]
0x043e26: smlabb   r0, r0, r8, r5
0x043e2a: add      r0, sb
0x043e2c: ldrb     r0, [r0, #1]
0x043e2e: cmp      r0, #1
0x043e30: it       eq
0x043e32: moveq    r0, #0xc
0x043e34: blx      #0xc4d20
0x043e38: mov      sl, r0
0x043e3a: ldrb     r0, [r6]
0x043e3c: smlabb   r0, r0, r8, r5
0x043e40: add      r0, sb
0x043e42: ldrb     r0, [r0, #2]
0x043e44: cmp      r0, #1
0x043e46: it       eq
0x043e48: moveq    r0, #0xc
0x043e4a: blx      #0xc4d20
0x043e4e: mov      r4, r0
0x043e50: ldrb     r0, [r6]
0x043e52: smlabb   r0, r0, r8, r5
0x043e56: add      r0, sb
0x043e58: ldrb     r0, [r0, #3]
0x043e5a: cmp      r0, #1
0x043e5c: it       eq
0x043e5e: moveq    r0, #0xc
0x043e60: blx      #0xc4d20
0x043e64: ldrb     r1, [r6]
0x043e66: add.w    r2, sl, fp
0x043e6a: add      r2, r4
0x043e6c: adds     r4, r2, r0
0x043e6e: smlabb   r1, r1, r8, r5
0x043e72: add      r1, sb
0x043e74: ldrb     r1, [r1, #4]
0x043e76: cmp      r1, #1
0x043e78: it       eq
0x043e7a: moveq    r1, #0xc
0x043e7c: mov      r0, r1
0x043e7e: blx      #0xc4d20
0x043e82: add      r0, r4
0x043e84: lsls     r0, r0, #1
0x043e86: uxth     r1, r0
0x043e88: ldr      r0, [sp, #4]
0x043e8a: lsls     r0, r0, #1
0x043e8c: uxth     r0, r0
0x043e8e: blx      #0xc4d50
0x043e92: add      r1, sp, #8
0x043e94: str.w    r0, [r1, sb, lsl #2]
0x043e98: add.w    sb, sb, #1
0x043e9c: cmp.w    sb, #5
0x043ea0: bne      #0x43df8
0x043ea2: ldrd     r5, r0, [sp, #8]
0x043ea6: movs     r4, #0
0x043ea8: ldrd     r3, r2, [sp, #0x10]
0x043eac: ldr      r1, [sp, #0x18]
0x043eae: bic.w    r5, r5, r5, asr #31
0x043eb2: cmp      r0, r5
0x043eb4: mov      r6, r5
0x043eb6: it       lt
0x043eb8: movlt    r6, r0
0x043eba: cmp      r0, #0
0x043ebc: it       gt
0x043ebe: movgt    r4, r6
0x043ec0: cmp      r0, r5
0x043ec2: mov      r6, r5
0x043ec4: it       gt
0x043ec6: movgt    r6, r0
0x043ec8: cmp      r0, #0
0x043eca: it       le
0x043ecc: movle    r6, r5
0x043ece: cmp      r3, r6
0x043ed0: mov      r0, r6
0x043ed2: it       gt
0x043ed4: movgt    r0, r3
0x043ed6: cmp      r3, r4
0x043ed8: it       le
0x043eda: movle    r0, r6
0x043edc: cmp      r2, r0
0x043ede: mov      r5, r0
0x043ee0: it       gt
0x043ee2: movgt    r5, r2
0x043ee4: cmp      r3, r6
0x043ee6: it       lt
0x043ee8: movlt    r6, r3
0x043eea: cmp      r3, r4
0x043eec: it       le
0x043eee: movle    r6, r4
0x043ef0: cmp      r2, r6
0x043ef2: it       le
0x043ef4: movle    r5, r0
0x043ef6: cmp      r1, r5
0x043ef8: it       lt
0x043efa: movlt    r5, r1
0x043efc: cmp      r2, r0
0x043efe: it       lt
0x043f00: movlt    r0, r2
0x043f02: cmp      r2, r6
0x043f04: it       le
0x043f06: movle    r0, r6
0x043f08: cmp      r1, r0
0x043f0a: it       gt
0x043f0c: movgt    r0, r5
0x043f0e: ldr      r1, [sp, #0x20]
0x043f10: ldr      r2, [pc, #0x48]   ; =0x85b26(547622)  @0x43f5c
0x043f12: add      r2, pc
0x043f14: ldr      r2, [r2]
0x043f16: ldr      r2, [r2]
0x043f18: cmp      r2, r1
0x043f1a: ittt     eq
0x043f1c: addeq    sp, #0x24
0x043f1e: popeq.w  {r8, sb, sl, fp}
0x043f22: popeq    {r4, r5, r6, r7, pc}
0x043f24: blx      #0xc48d0
0x043f28: ldr      r0, [pc, #0x34]   ; =0xffff1d67(4294909287)  @0x43f60
0x043f2a: movw     r1, #0x57b
0x043f2e: ldr      r2, [pc, #0x34]   ; =0xffff1da6(4294909350)  @0x43f64
0x043f30: ldr      r3, [pc, #0x34]   ; =0xffff40eb(4294918379)  @0x43f68
0x043f32: add      r0, pc
0x043f34: add      r2, pc
0x043f36: add      r3, pc
0x043f38: blx      #0xc4a40
0x043f3c: ldr      r0, [pc, #0x2c]   ; =0xffff1d53(4294909267)  @0x43f6c
0x043f3e: movw     r1, #0x57c
0x043f42: ldr      r2, [pc, #0x2c]   ; =0xffff1d92(4294909330)  @0x43f70
0x043f44: ldr      r3, [pc, #0x2c]   ; =0xffff2e56(4294913622)  @0x43f74
0x043f46: add      r0, pc
0x043f48: add      r2, pc
0x043f4a: add      r3, pc
0x043f4c: blx      #0xc4a40
0x043f50: ldrb     r0, [r2, r2]
0x043f52: movs     r0, r1
0x043f54: bmi      #0x43f14
0x043f56: movs     r0, r1
0x043f58: b        #0x43f90
0x043f5a: movs     r0, r1
0x043f5c: ldrh     r6, [r4, r4]
0x043f5e: movs     r0, r1
0x043f60: adds     r7, r4, #5

; ---- met_to_class @0x68d10 (bereits portiert) ----
0x068d10: push     {r4, r5, r7, lr}
0x068d12: add      r7, sp, #8
0x068d14: ldr      r2, [pc, #0x58]   ; =0x13b878(1292408)  @0x68d70
0x068d16: ldr      r5, [pc, #0x5c]   ; =0x62e96(405142)  @0x68d74
0x068d18: add      r2, pc
0x068d1a: add      r5, pc
0x068d1c: ldrb     r2, [r2]
0x068d1e: add.w    r3, r5, r2, lsl #2
0x068d22: ldrh     r3, [r3, #2]
0x068d24: add.w    r4, r3, r3, lsl #2
0x068d28: lsls     r4, r4, #1
0x068d2a: cmp      r4, r1
0x068d2c: blo      #0x68d34
0x068d2e: cmp.w    r0, r3, lsl #1
0x068d32: bls      #0x68d38
0x068d34: movs     r0, #4
0x068d36: pop      {r4, r5, r7, pc}
0x068d38: ldrh.w   r2, [r5, r2, lsl #2]
0x068d3c: mov      ip, r0
0x068d3e: add.w    r0, r2, r2, lsl #2
0x068d42: lsls     r3, r0, #1
0x068d44: cmp      r3, r1
0x068d46: mov.w    r0, #3
0x068d4a: itt      hs
0x068d4c: lslhs    r2, r2, #1
0x068d4e: cmphs    r2, ip
0x068d50: bhs      #0x68d54
0x068d52: pop      {r4, r5, r7, pc}
0x068d54: cmp.w    ip, #0x73
0x068d58: mov.w    r0, #2
0x068d5c: it       ls
0x068d5e: cmpls.w  r1, #0x240
0x068d62: bhi      #0x68d52
0x068d64: movs     r0, #0
0x068d66: lsrs     r1, r1, #4
0x068d68: cmp      r1, #0x14
0x068d6a: it       hi
0x068d6c: movhi    r0, #1
0x068d6e: pop      {r4, r5, r7, pc}

; ---- actinfo_get_minutes(state, met_class_t) @0x441e0 ----
0x0441e0: push     {r4, r5, r6, r7, lr}
0x0441e2: add      r7, sp, #0xc
0x0441e4: push.w   {r8, sb, sl}
0x0441e8: sub      sp, #8
0x0441ea: mov      sb, r0
0x0441ec: ldr      r0, [pc, #0x70]   ; =0x85848(546888)  @0x44260
0x0441ee: movs     r6, #0
0x0441f0: add      r0, pc
0x0441f2: ldr      r0, [r0]
0x0441f4: ldr      r0, [r0]
0x0441f6: str      r0, [sp, #4]
0x0441f8: ldrsh.w  r0, [sb, #0xe]
0x0441fc: strh     r6, [r7, #-0x1e]
0x044200: cmp      r0, #1
0x044202: blt      #0x44244
0x044204: sub.w    r8, r7, #0x1e
0x044208: mov      sl, r1
0x04420a: uxth     r5, r0
0x04420c: movs     r4, #0
0x04420e: b        #0x4422c
0x044210: ldrsh.w  r0, [sb, #0x678]
0x044214: cmp      r4, r0
0x044216: mov.w    r0, #0
0x04421a: it       ge
0x04421c: movge    r0, #1
0x04421e: cmp      r0, sl
0x044220: add.w    r4, r4, #1
0x044224: it       eq
0x044226: addeq    r6, #1
0x044228: cmp      r5, r4
0x04422a: beq      #0x44244
0x04422c: sxth     r1, r4
0x04422e: mov      r0, r8
0x044230: bl       #0x44130
0x044234: cmp      r0, #1
0x044236: bne      #0x4421e
0x044238: ldrsh.w  r0, [sb, #0x676]
0x04423c: cmp      r4, r0
0x04423e: bgt      #0x44210
0x044240: movs     r0, #1
0x044242: b        #0x4421e
0x044244: ldr      r0, [sp, #4]
0x044246: ldr      r1, [pc, #0x1c]   ; =0x857f0(546800)  @0x44264
0x044248: add      r1, pc
0x04424a: ldr      r1, [r1]
0x04424c: ldr      r1, [r1]
0x04424e: cmp      r1, r0
0x044250: itttt    eq
0x044252: uxtheq   r0, r6
0x044254: addeq    sp, #8
0x044256: popeq.w  {r8, sb, sl}
0x04425a: popeq    {r4, r5, r6, r7, pc}
0x04425c: blx      #0xc48d0
0x044260: ldr      r0, [r1, r1]
0x044262: movs     r0, r1
0x044264: ldrsb    r0, [r6, r7]
0x044266: movs     r0, r1
0x044268: push     {r4, r5, r6, r7, lr}
0x04426a: add      r7, sp, #0xc
0x04426c: push.w   {r8, sb, fp}
0x044270: ldrh     r6, [r1]
0x044272: movw     lr, #0xffff
0x044276: mov.w    r3, #0
0x04427a: strh.w   lr, [r1]
0x04427e: strh     r3, [r2]
