#include <flutter/runtime_effect.glsl>
uniform vec2 size;
uniform vec2 at0;
uniform vec2 at1;
uniform vec2 at2;
uniform vec2 at3;
uniform vec2 at4;
uniform float radius;
out vec4 color;

float pull(vec2 p, vec2 c) {
  vec2 d = p - c;
  return radius * radius / max(dot(d, d), 1.0);
}

void main() {
  vec2 p = FlutterFragCoord().xy;
  float f0 = pull(p, at0), f1 = pull(p, at1), f2 = pull(p, at2), f3 = pull(p, at3), f4 = pull(p, at4);
  float sum = f0 + f1 + f2 + f3 + f4;
  vec3 c = (vec3(0.357, 0.239, 0.961) * f0 + vec3(1.0, 0.353, 0.165) * f1 + vec3(0.106, 0.549, 0.973) * f2 +
            vec3(0.761, 0.937, 0.271) * f3 + vec3(0.910, 0.365, 0.722) * f4) / sum;
  float a = smoothstep(0.97, 1.03, sum);
  color = vec4(c * a, a);
}
