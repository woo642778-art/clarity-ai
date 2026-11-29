"""Validate the public ESR model using ONNX Runtime CPU (optional CI test)."""
import argparse
import zipfile
import numpy as np
import onnxruntime as ort

p = argparse.ArgumentParser()
p.add_argument("archive")
a = p.parse_args()
with zipfile.ZipFile(a.archive) as z:
    model = z.read("models/esr.onnx")
opts = ort.SessionOptions()
opts.intra_op_num_threads = 2
opts.inter_op_num_threads = 1
session = ort.InferenceSession(model, sess_options=opts, providers=["CPUExecutionProvider"])
inp = session.get_inputs()[0]
out = session.get_outputs()[0]
if inp.type != "tensor(float)" or out.type != "tensor(float)":
    raise RuntimeError("ESR must use float32 input/output")
x = np.random.default_rng(42).random((1, 3, 32, 32), dtype=np.float32)
y = session.run([out.name], {inp.name: x})[0]
if y.shape != (1, 3, 128, 128) or not np.isfinite(y).all():
    raise RuntimeError("unexpected ESR output: " + str(y.shape))
print("Public ESR CPU smoke test passed:", inp.name, x.shape, "->", out.name, y.shape)
