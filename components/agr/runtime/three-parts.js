// The parts of three.js the computer scenes use (agr-runtime.js loadThree). Imported on computers only: phones draw no 3D
// (Devon, 9 Dec 2026). Named re-exports keep the bundle to these parts, as the static imports they replace did.
export { ACESFilmicToneMapping, AmbientLight, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, Group, LinearSRGBColorSpace, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NoColorSpace, PMREMGenerator, PerspectiveCamera, Raycaster, SRGBColorSpace, Scene, TextureLoader, TorusGeometry, Vector2, Vector3, WebGLRenderer } from 'three'
export { CSS3DRenderer, CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js'
