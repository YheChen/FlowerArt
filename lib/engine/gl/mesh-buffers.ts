import type { MeshData } from "../mesh";

/**
 * How much of each of four neighboring keyframes to take, `t` of the way from the second to the
 * third. Catmull-Rom weights: straight blending would make the paper jerk at every keyframe.
 */
export function blendWeights(t: number): [number, number, number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  return [-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2];
}

/** One mesh on the GPU, with one or more keyframes of vertex positions. */
export class MeshBuffers {
  private readonly vao: WebGLVertexArrayObject;
  private readonly positions: WebGLBuffer;
  private readonly rest: WebGLBuffer[] = [];
  private readonly indexCount: number;
  private readonly frameBytes: number;
  private frames = 0;
  private bound = "";

  constructor(
    private readonly gl: WebGL2RenderingContext,
    mesh: MeshData,
    /** How many keyframes there is room for. */
    private readonly capacity = 1,
  ) {
    this.frameBytes = mesh.vertexCount * 12;
    this.indexCount = mesh.indices.length;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    this.positions = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positions);
    gl.bufferData(gl.ARRAY_BUFFER, this.frameBytes * capacity, gl.STATIC_DRAW);

    const colors = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, colors);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 0, 0);

    const ids = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ids);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.ids, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribIPointer(5, 2, gl.UNSIGNED_SHORT, 0, 0);

    const index = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.rest.push(colors, ids, index);

    if (capacity === 1) this.setKeyframe(0, mesh.positions);
  }

  setKeyframe(slot: number, positions: Float32Array): void {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positions);
    gl.bufferSubData(gl.ARRAY_BUFFER, slot * this.frameBytes, positions);
    this.frames = Math.max(this.frames, slot + 1);
  }

  /** `at` runs from 0 (first keyframe) to 1 (last keyframe). */
  draw(at: number, blend: WebGLUniformLocation | null): void {
    const { gl } = this;
    if (this.frames === 0 || this.indexCount === 0) return;
    const last = this.capacity - 1;
    const x = Math.max(0, Math.min(1, at)) * last;
    const k = Math.min(Math.max(0, last - 1), Math.floor(x));
    const t = last === 0 ? 0 : x - k;
    const slots = [Math.max(0, k - 1), k, Math.min(last, k + 1), Math.min(last, k + 2)];

    gl.bindVertexArray(this.vao);
    const key = slots.join();
    if (key !== this.bound) {
      this.bound = key;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.positions);
      for (let i = 0; i < 4; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, slots[i] * this.frameBytes);
      }
    }
    gl.uniform4f(blend, ...blendWeights(t));
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    const { gl } = this;
    gl.deleteVertexArray(this.vao);
    gl.deleteBuffer(this.positions);
    for (const buffer of this.rest) gl.deleteBuffer(buffer);
  }
}
