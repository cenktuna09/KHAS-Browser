from benchmark import center,pixels,Image,Path,np
def verify():
    actual=pixels(Path("out/mid.rgba").read_bytes())
    ref=pixels(Image.open("results/reference/1.png").convert("RGBA").tobytes())
    err=np.linalg.norm(center(actual)-center(ref))
    print("native midpoint error (px)",err)
    assert err<1
