(function () {
  "use strict";

  let scene, camera, renderer, particles, shapes, clock;
  const PARTICLE_COUNT = 600;
  const SHAPE_COUNT = 6;

  function getThemeColors() {
    const dark = document.documentElement.dataset.theme === "dark";
    return {
      dark,
      bg: dark ? 0x111111 : 0xffffff,
      particle: dark ? 0x555555 : 0xaaaaaa,
      wireframe1: dark ? 0x444444 : 0xbbbbbb,
      wireframe2: dark ? 0x333333 : 0xcccccc,
      wireframe3: dark ? 0x555555 : 0x999999,
      particleOpacity: dark ? 0.12 : 0.08,
      wireOpacity: dark ? 0.06 : 0.04,
    };
  }

  function init() {
    const container = document.getElementById("three-bg");
    if (!container) return;

    clock = new THREE.Clock();
    const colors = getThemeColors();

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.z = 30;

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    createParticles(colors);
    createShapes(colors);

    window.addEventListener("resize", onResize);

    new MutationObserver(onThemeChange).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    animate();
  }

  function createParticles(colors) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const velocities = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * 60;
      positions[i3 + 1] = (Math.random() - 0.5) * 40;
      positions[i3 + 2] = (Math.random() - 0.5) * 30;

      velocities[i3] = (Math.random() - 0.5) * 0.008;
      velocities[i3 + 1] = (Math.random() - 0.5) * 0.008;
      velocities[i3 + 2] = (Math.random() - 0.5) * 0.005;

      sizes[i] = Math.random() * 1.2 + 0.3;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
    geo.userData.velocities = velocities;

    const mat = new THREE.PointsMaterial({
      color: colors.particle,
      size: 0.8,
      transparent: true,
      opacity: colors.particleOpacity,
      sizeAttenuation: true,
      depthWrite: false,
    });

    particles = new THREE.Points(geo, mat);
    scene.add(particles);
  }

  function createShapes(colors) {
    shapes = [];

    const configs = [
      { geo: new THREE.IcosahedronGeometry(2.5, 0), color: colors.wireframe1, pos: [-18, 6, -12], speed: 0.15 },
      { geo: new THREE.OctahedronGeometry(1.8, 0), color: colors.wireframe2, pos: [20, -5, -10], speed: 0.12 },
      { geo: new THREE.TetrahedronGeometry(2, 0), color: colors.wireframe3, pos: [-10, -10, -14], speed: 0.18 },
      { geo: new THREE.TorusGeometry(1.8, 0.5, 8, 16), color: colors.wireframe1, pos: [16, 10, -16], speed: 0.1 },
      { geo: new THREE.DodecahedronGeometry(1.5, 0), color: colors.wireframe2, pos: [2, 12, -18], speed: 0.14 },
      { geo: new THREE.IcosahedronGeometry(1.6, 1), color: colors.wireframe3, pos: [-20, -2, -20], speed: 0.11 },
    ];

    configs.forEach((cfg) => {
      const mat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        wireframe: true,
        transparent: true,
        opacity: colors.wireOpacity,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(cfg.geo, mat);
      mesh.position.set(...cfg.pos);
      mesh.userData.speed = cfg.speed;
      mesh.userData.baseY = cfg.pos[1];
      mesh.userData.phase = Math.random() * Math.PI * 2;
      scene.add(mesh);
      shapes.push(mesh);
    });
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function onThemeChange() {
    const colors = getThemeColors();

    if (particles) {
      particles.material.color.setHex(colors.particle);
      particles.material.opacity = colors.particleOpacity;
    }

    if (shapes) {
      const wireColors = [colors.wireframe1, colors.wireframe2, colors.wireframe3];
      shapes.forEach((mesh, i) => {
        mesh.material.color.setHex(wireColors[i % 3]);
        mesh.material.opacity = colors.wireOpacity;
      });
    }
  }

  function animate() {
    requestAnimationFrame(animate);

    const t = clock.getElapsedTime();

    if (particles) {
      const pos = particles.geometry.attributes.position.array;
      const vel = particles.geometry.userData.velocities;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        pos[i3] += vel[i3];
        pos[i3 + 1] += vel[i3 + 1];
        pos[i3 + 2] += vel[i3 + 2];

        if (pos[i3] > 30) pos[i3] = -30;
        if (pos[i3] < -30) pos[i3] = 30;
        if (pos[i3 + 1] > 20) pos[i3 + 1] = -20;
        if (pos[i3 + 1] < -20) pos[i3 + 1] = 20;
        if (pos[i3 + 2] > 15) pos[i3 + 2] = -15;
        if (pos[i3 + 2] < -15) pos[i3 + 2] = 15;
      }

      particles.geometry.attributes.position.needsUpdate = true;
      particles.rotation.y = t * 0.02;
    }

    shapes.forEach((mesh) => {
      const s = mesh.userData.speed;
      mesh.rotation.x += s * 0.01;
      mesh.rotation.y += s * 0.015;
      mesh.rotation.z += s * 0.005;
      mesh.position.y =
        mesh.userData.baseY + Math.sin(t * 0.4 + mesh.userData.phase) * 1.2;
    });

    renderer.render(scene, camera);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
