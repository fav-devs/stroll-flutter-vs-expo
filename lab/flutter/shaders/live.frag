#include <flutter/runtime_effect.glsl>
uniform vec2 size;
uniform float time;
uniform sampler2D picture;
out vec4 color;

void main() {
  vec2 uv = FlutterFragCoord().xy / size;
  uv.x += 0.012 * sin(uv.y * 40.0 + time * 6.0);
  vec4 c = texture(picture, uv);
  float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 duo = mix(vec3(0.20, 0.10, 0.55), vec3(1.0, 0.78, 0.45), g);
  color = vec4(duo * c.a, c.a);
}
