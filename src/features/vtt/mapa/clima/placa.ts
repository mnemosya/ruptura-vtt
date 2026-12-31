/** Ferramentas curtas de WebGL2 para os efeitos do mapa. */

export type Valor = number | readonly number[] | Float32Array;
export interface Programa { p: WebGLProgram; u: Map<string, { onde: WebGLUniformLocation; tipo: number }> | null }

export type Placa = ReturnType<typeof criarPlaca>;

export function criarPlaca(gl: WebGL2RenderingContext, cabeca: string) {
  // Com esta extensão a placa compila sem travar a mesa; sem ela, compila na hora.
  const paralelo = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;

  const programa = (vertice: string, pixel: string): Programa => {
    const p = gl.createProgram()!;
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, pixel]] as const) {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, cabeca + fonte);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    return { p, u: null };
  };

  /** Pronto para desenhar? A primeira resposta "sim" também anota os parâmetros do programa. */
  const pronto = (x: Programa): boolean => {
    if (x.u) return true;
    if (gl.isContextLost()) return false;
    if (paralelo && !gl.getProgramParameter(x.p, paralelo.COMPLETION_STATUS_KHR)) return false;
    x.u = new Map();
    if (!gl.getProgramParameter(x.p, gl.LINK_STATUS)) {
      const erros = (gl.getAttachedShaders(x.p) ?? []).map((s) => gl.getShaderInfoLog(s)).filter(Boolean).join("\n");
      console.error("Efeito do mapa não compilou:", gl.getProgramInfoLog(x.p), erros);
      return true;
    }
    const n = gl.getProgramParameter(x.p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(x.p, i)!;
      const onde = gl.getUniformLocation(x.p, info.name);
      if (onde) x.u.set(info.name.replace("[0]", ""), { onde, tipo: info.type });
    }
    return true;
  };

  /** Liga o programa e envia os valores; nome que o programa não usa é ignorado. */
  const usar = (x: Programa, valores: Record<string, Valor>) => {
    gl.useProgram(x.p);
    for (const [nome, v] of Object.entries(valores)) {
      const alvo = x.u?.get(nome);
      if (!alvo) continue;
      if (typeof v === "number") {
        if (alvo.tipo === gl.FLOAT) gl.uniform1f(alvo.onde, v); else gl.uniform1i(alvo.onde, v);
      } else if (alvo.tipo === gl.FLOAT_VEC2) gl.uniform2fv(alvo.onde, v);
      else if (alvo.tipo === gl.FLOAT_VEC3) gl.uniform3fv(alvo.onde, v);
      else gl.uniform4fv(alvo.onde, v);
    }
  };

  const textura = (): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const deTela = (t: WebGLTexture, tela: HTMLCanvasElement) => {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tela);
  };

  /** Textura em que se desenha; `medir` só refaz quando o tamanho muda. */
  const alvo = () => {
    const t = textura(), b = gl.createFramebuffer()!;
    let l = 0, a = 0;
    return {
      t, b,
      medir(nl: number, na: number): boolean {
        if (nl === l && na === a) return false;
        l = nl; a = na;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, l, a, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, b);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return true;
      },
      abrir() { gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.viewport(0, 0, l, a); },
      get l() { return l; }, get a() { return a; },
    };
  };
  const ligar = (unidade: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, t); };

  return { gl, programa, pronto, usar, textura, deTela, alvo, ligar };
}
