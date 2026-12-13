/** A bounded GPU workload on the same WebGPU queue as FlyHigh.
 * No spin waits, and never more than one outstanding batch. */
export async function makeWorkload(device) {
  const buffer=device.createBuffer({size:1024*1024,usage:GPUBufferUsage.STORAGE})
  const pipeline=await device.createComputePipelineAsync({
    layout:'auto',
    compute:{entryPoint:'main',module:device.createShaderModule({code:`
      @group(0) @binding(0) var<storage, read_write> field: array<f32>;
      @compute @workgroup_size(64)
      fn main(@builtin(global_invocation_id) gid:vec3u) {
        let i=gid.x;
        var f=field[i]+f32(i)*0.001;
        for(var j=0u; j<256u; j++) {
          f=sin(f*1.731+0.02)+cos(f+0.12);
        }
        field[i]=f;
      }`})}
  })
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]})
  let busy=false
  return async function submit(count){
    if(busy||!count)return null
    busy=true
    try {
      const start=performance.now()
      const enc=device.createCommandEncoder()
      const pass=enc.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0,group)
      for(let i=0;i<count;i++)pass.dispatchWorkgroups(4096)
      pass.end()
      device.queue.submit([enc.finish()])
      await device.queue.onSubmittedWorkDone()
      return performance.now()-start
    } finally {busy=false}
  }
}
