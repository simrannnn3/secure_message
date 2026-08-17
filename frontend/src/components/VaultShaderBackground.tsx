import React, { useEffect, useRef } from 'react';

/**
 * WebGL Deep Vault Organic Waves & Glowing Secure Data Shader
 * Flowing deep midnight blue (#0F172A), deep violet (#2E1065), obsidian (#050505),
 * with glowing data points and subtle scanlines.
 */
export const VaultShaderBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl') || (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return;

    let animationFrameId: number;
    let isPaused = false;

    const syncSize = () => {
      if (!canvas) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    syncSize();
    window.addEventListener('resize', syncSize);

    const handleVisibilityChange = () => {
      isPaused = document.hidden;
      if (!isPaused) {
        render(performance.now());
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const vs = `attribute vec2 a_position;
varying vec2 v_texCoord;
void main() {
  v_texCoord = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;

    const fs = `precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
varying vec2 v_texCoord;

void main() {
    vec2 uv = v_texCoord;
    vec2 p = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.y, u_resolution.x);
    
    // Deep vault colors
    vec3 color1 = vec3(0.06, 0.09, 0.16); // Midnight Blue (#0F172A)
    vec3 color2 = vec3(0.12, 0.08, 0.22); // Deep Violet (#2E1065)
    vec3 color3 = vec3(0.02, 0.02, 0.03); // Obsidian Deep (#050505)
    
    float t = u_time * 0.18;
    
    // Flowing organic shapes
    for(float i = 1.0; i < 4.0; i++) {
        p.x += 0.3 / i * sin(i * 3.0 * p.y + t + cos(t / 2.0));
        p.y += 0.3 / i * cos(i * 3.0 * p.x + t + sin(t / 2.0));
    }
    
    float noise = 0.5 + 0.5 * sin(p.x + p.y);
    vec3 baseColor = mix(color1, color2, noise);
    baseColor = mix(baseColor, color3, length(uv - 0.5) * 1.2);
    
    // Glowing particles / "Secure Data" points
    float glow = 0.0;
    for(float i = 0.0; i < 10.0; i++) {
        vec2 target = vec2(sin(t + i * 0.7), cos(t * 0.8 + i * 1.3)) * 0.8;
        float d = length(p - target);
        glow += 0.0025 / (d * d + 0.012);
    }
    
    vec3 finalColor = baseColor + glow * vec3(0.4, 0.5, 0.95);
    
    // Subtle scanlines for a technical feel
    float scanline = sin(gl_FragCoord.y * 0.5) * 0.015;
    finalColor -= scanline;
    
    gl_FragColor = vec4(finalColor, 0.92);
}`;

    function createShader(type: number, src: string) {
      const shader = gl!.createShader(type);
      if (!shader) return null;
      gl!.shaderSource(shader, src);
      gl!.compileShader(shader);
      return shader;
    }

    const vertShader = createShader(gl.VERTEX_SHADER, vs);
    const fragShader = createShader(gl.FRAGMENT_SHADER, fs);
    if (!vertShader || !fragShader) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vertShader);
    gl.attachShader(prog, fragShader);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const pos = gl.getAttribLocation(prog, 'a_position');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uRes = gl.getUniformLocation(prog, 'u_resolution');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');

    let mouse = { x: canvas.width / 2, y: canvas.height / 2 };
    const handleMouseMove = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width && rect.height) {
        mouse.x = event.clientX - rect.left;
        mouse.y = rect.height - (event.clientY - rect.top);
      }
    };
    window.addEventListener('mousemove', handleMouseMove);

    const render = (t: number) => {
      if (isPaused) return;

      syncSize();
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (uTime) gl.uniform1f(uTime, t * 0.001);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uMouse) gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      animationFrameId = requestAnimationFrame(render);
    };

    render(performance.now());

    return () => {
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none opacity-45 mix-blend-screen overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
