"""Byte-level packers: inverse of the ring parsers in dump_steps_golden.py / src/steps.ts.
pack_step_codes(27 codes) -> (e[14], f[14]) bytes of a 0x7e/0x7f pair; pack_motion_body(8 cols) -> 6-byte 0x47 body.
Bit widths per code: [10,8,8, 9,9,9,7,8,8,8,8, 9,9,9,7,8,8,8,8, 9,9,9,7,8,8,8,8]."""
BITS = [10, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8]

def pack_step_codes(c):
    assert len(c) == 27
    for k, b in enumerate(BITS): assert 0 <= c[k] < (1 << b), f"code {k} out of range"
    e = [0] * 14; f = [0] * 14; f13 = 0
    e[0] = c[3] >> 1; e[3] = ((c[3] & 1) << 7) | c[6]
    e[1] = c[4] >> 1; f13 |= (c[4] & 1) << 7
    e[2] = c[5] >> 1; f13 |= (c[5] & 1) << 6
    e[4], e[5], e[6], e[7] = c[7], c[8], c[9], c[10]
    e[8] = c[11] >> 1; e[11] = ((c[11] & 1) << 7) | c[14]
    e[9] = c[12] >> 1; f13 |= (c[12] & 1) << 5
    e[10] = c[13] >> 1; f13 |= (c[13] & 1) << 4
    e[12], e[13] = c[15], c[16]
    f[0], f[1] = c[17], c[18]
    f[2] = c[19] >> 1; f[5] = ((c[19] & 1) << 7) | c[22]
    f[3] = c[20] >> 1; f13 |= (c[20] & 1) << 3
    f[4] = c[21] >> 1; f13 |= (c[21] & 1) << 2
    f[6], f[7], f[8], f[9] = c[23], c[24], c[25], c[26]
    f[10] = c[0] >> 2; f13 |= c[0] & 3
    f[11], f[12] = c[1], c[2]
    f[13] = f13
    return e, f

def pack_motion_body(cols):
    """[orientation, motion_seconds, x, y, z, regular, low_int, high_int] -> 6 bytes (x/y/z multiples of 8, i8 range)."""
    o, sec, x, y, z, reg, low, high = [int(v) for v in cols]
    to_u8 = lambda v: (v // 8) & 0xFF
    return [((o & 7) << 5) | (sec & 0x1F), to_u8(x), to_u8(y), to_u8(z), ((reg & 1) << 7) | (low & 0x3F), high & 0x3F]

if __name__ == "__main__":
    import random, sys, os
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    from dump_steps_golden import extract_step_codes, motion_cols_from_body
    rng = random.Random(1)
    for _ in range(2000):
        c = [rng.randrange(1 << b) for b in BITS]
        e, f = pack_step_codes(c)
        assert extract_step_codes(e, f) == c, (c, extract_step_codes(e, f))
        cols = [rng.randrange(8), rng.randrange(32), rng.randrange(-128, 128) * 8, rng.randrange(-128, 128) * 8, rng.randrange(-128, 128) * 8, rng.randrange(2), rng.randrange(64), rng.randrange(64)]
        assert motion_cols_from_body(pack_motion_body(cols)) == cols, (cols, motion_cols_from_body(pack_motion_body(cols)))
    print("ringbytes round-trip OK (2000 random codes + motion rows)")
