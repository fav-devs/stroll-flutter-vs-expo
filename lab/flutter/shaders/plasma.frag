#include <flutter/runtime_effect.glsl>
uniform vec2 size;
uniform float time;
out vec4 color;

void main() {
  vec2 p = FlutterFragCoord().xy / size.x * 6.0;
  float v = sin(p.x + time * 1.3) + sin(p.y * 1.2 + time) + sin((p.x + p.y) * 0.8 + time * 1.7);
  vec2 c = p - vec2(3.0 + 2.0 * sin(time * 0.6), 5.0 + 2.0 * cos(time * 0.8));
  v += sin(sqrt(dot(c, c) + 1.0) * 2.0 - time * 2.0);
  vec3 a = vec3(0.357, 0.239, 0.961), b = vec3(1.0, 0.353, 0.165), d = vec3(0.106, 0.549, 0.973);
  vec3 mixed = mix(a, b, 0.5 + 0.5 * sin(v * 1.5));
  color = vec4(mix(mixed, d, 0.5 + 0.5 * cos(v * 1.1 + time)), 1.0);
}
