import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE_URL = __ENV.API_BASE_URL || 'https://admin-proyectos-pruebas-production.up.railway.app';
// Nota SRE: en Ejercicio5MyAPIGestor (TareasController.java) el endpoint real es /getTarea;
// /obtenerTareas corresponde al proxy del frontend Ejercicio5Cliente (GestorController.java).
const TAREAS_PATH = __ENV.TAREAS_PATH || '/getTarea';

const loginDuration = new Trend('endpoint_login_duration', true);
const proyectosDuration = new Trend('endpoint_proyectos_duration', true);
const tareasDuration = new Trend('endpoint_tareas_duration', true);
const functionalErrorRate = new Rate('functional_errors');

export const options = {
  stages: [
    { duration: '15s', target: 5 },  // Warm-up controlado
    { duration: '30s', target: 15 }, // Carga sostenida segura para plan gratuito
    { duration: '15s', target: 0 },  // Cool-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2500'],
    http_req_failed: ['rate<0.05'],
    functional_errors: ['rate<0.05'],
  },
};

const jsonHeaders = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
};

export default function () {
  group('Flujo real Gestor de Proyectos', function () {
    // 1. Autenticacion de usuario
    const loginPayload = JSON.stringify({
      correo_electronico: 'ana22533@cbtis75.edu.mx',
      contrasena: '1234',
    });

    const loginRes = http.post(`${BASE_URL}/getUsuarioLogin`, loginPayload, {
      headers: jsonHeaders,
      tags: { endpoint: 'getUsuarioLogin' },
    });
    loginDuration.add(loginRes.timings.duration);

    let loginBody = null;
    try {
      loginBody = loginRes.json();
    } catch (_) {
      loginBody = null;
    }

    const loginOk = check(loginRes, {
      'login HTTP 200': (r) => r.status === 200,
      'login usuario valido (nombre != 000)': () =>
        loginBody !== null && loginBody.nombre && loginBody.nombre !== '000',
    });
    functionalErrorRate.add(!loginOk);

    // 2. Consulta de proyectos del usuario
    const proyectosPayload = JSON.stringify({
      id_usuario: 131,
    });

    const proyectosRes = http.post(`${BASE_URL}/buscarProyectos`, proyectosPayload, {
      headers: jsonHeaders,
      tags: { endpoint: 'buscarProyectos' },
    });
    proyectosDuration.add(proyectosRes.timings.duration);

    let proyectosBody = null;
    try {
      proyectosBody = proyectosRes.json();
    } catch (_) {
      proyectosBody = null;
    }

    const proyectosOk = check(proyectosRes, {
      'buscarProyectos HTTP 200': (r) => r.status === 200,
      'buscarProyectos retorna arreglo': () => Array.isArray(proyectosBody),
    });
    functionalErrorRate.add(!proyectosOk);

    // 3. Consulta de tareas del proyecto
    const tareasPayload = JSON.stringify({
      id_proyecto: 197,
    });

    const tareasRes = http.post(`${BASE_URL}${TAREAS_PATH}`, tareasPayload, {
      headers: jsonHeaders,
      tags: { endpoint: 'obtenerTareas' },
    });
    tareasDuration.add(tareasRes.timings.duration);

    let tareasBody = null;
    try {
      tareasBody = tareasRes.json();
    } catch (_) {
      tareasBody = null;
    }

    const tareasOk = check(tareasRes, {
      'obtenerTareas HTTP 200': (r) => r.status === 200,
      'obtenerTareas retorna arreglo': () => Array.isArray(tareasBody),
    });
    functionalErrorRate.add(!tareasOk);
  });

  sleep(1);
}
