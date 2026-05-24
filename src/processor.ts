export interface AdjustmentParams {
    brightness: number;
    contrast: number;
    saturation: number;
}

export class ImageProcessor {
    private canvas: HTMLCanvasElement;
    private gl: WebGLRenderingContext;
    private program: WebGLProgram;

    constructor() {
        this.canvas = document.createElement('canvas');
        const gl = this.canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
        if (!gl) throw new Error("WebGL not supported");
        this.gl = gl;
        this.program = this.initProgram();
    }

    private initProgram(): WebGLProgram {
        const gl = this.gl;
        const vsSource = `
            attribute vec2 a_position;
            attribute vec2 a_texCoord;
            varying vec2 v_texCoord;
            void main() {
                gl_Position = vec4(a_position, 0, 1);
                v_texCoord = a_texCoord;
            }
        `;

        const fsSource = `
            precision mediump float;
            varying vec2 v_texCoord;
            uniform sampler2D u_image;
            uniform float u_brightness;
            uniform float u_contrast;
            uniform float u_saturation;

            void main() {
                vec4 color = texture2D(u_image, v_texCoord);
                
                // 1. Brightness
                vec3 rgb = color.rgb + u_brightness;

                // 2. Contrast
                rgb = (rgb - 0.5) * u_contrast + 0.5;

                // 3. Color (Saturation/Chromaticity)
                float luminance = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
                rgb = mix(vec3(luminance), rgb, u_saturation);

                gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), color.a);
            }
        `;

        const vs = this.compileShader(gl.VERTEX_SHADER, vsSource);
        const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSource);
        const program = gl.createProgram()!;
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        return program;
    }

    private compileShader(type: number, source: string): WebGLShader {
        const gl = this.gl;
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(shader));
        }
        return shader;
    }

    async process(image: HTMLImageElement | HTMLCanvasElement, params: AdjustmentParams): Promise<Blob> {
        const gl = this.gl;
        this.canvas.width = image.width;
        this.canvas.height = image.height;

        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
        gl.useProgram(this.program);

        const positionBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
        const posLoc = gl.getAttribLocation(this.program, "a_position");
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        const texBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, texBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,1, 1,1, 0,0, 0,0, 1,1, 1,0]), gl.STATIC_DRAW);
        const texLoc = gl.getAttribLocation(this.program, "a_texCoord");
        gl.enableVertexAttribArray(texLoc);
        gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 0, 0);

        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

        gl.uniform1f(gl.getUniformLocation(this.program, "u_brightness"), params.brightness);
        gl.uniform1f(gl.getUniformLocation(this.program, "u_contrast"), params.contrast);
        gl.uniform1f(gl.getUniformLocation(this.program, "u_saturation"), params.saturation);

        gl.drawArrays(gl.TRIANGLES, 0, 6);

        return new Promise(resolve => {
            this.canvas.toBlob(blob => resolve(blob!), 'image/jpeg', 0.95);
        });
    }
}
