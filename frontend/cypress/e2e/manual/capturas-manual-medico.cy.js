// Capturas para el manual del médico. Solo contra dev (Pruebas). Uso:
// npx cypress run --spec cypress/e2e/manual/capturas-manual-medico.cy.js
const api = () => Cypress.env('apiUrl');
let session;

const shot = (name) => { cy.wait(2500); cy.document().then((d) => d.querySelectorAll('[aria-label="Avisos de tu cuenta"]').forEach((e) => e.remove())); cy.screenshot(name, { capture: 'viewport', overwrite: true }); };
const visitAs = (path) => cy.visit(path, {
  onBeforeLoad(win) {
    if (!session) { win.localStorage.clear(); return; }
    win.localStorage.setItem('citamed_token', session.token);
    win.localStorage.setItem('citamed_user', JSON.stringify(session.user));
  }
});

describe('Capturas del manual del médico', () => {
  before(() => {
    expect(Cypress.config('baseUrl')).to.match(/dev\.|localhost/);
    cy.request('POST', `${api()}/auth/login`, { email: 'doctor@citamed.ve', password: 'Doctor123!' })
      .then((r) => { session = r.body.data; });
  });

  const pages = [
    ['01-portada', '/', false],
    ['02-registro', '/registro', false],
    ['03-login', '/login', false],
    ['04-panel', '/medico/dashboard', true],
    ['05-verificacion', '/medico/verificacion', true],
    ['06-perfil-info', '/medico/perfil/editar?tab=info', true],
    ['07-perfil-servicios', '/medico/perfil/editar?tab=services', true],
    ['08-perfil-consultorio', '/medico/perfil/editar?tab=location', true],
    ['09-horario', '/medico/agenda?tab=availability', true],
    ['10-agenda', '/medico/agenda', true],
    ['11-sala-espera', '/medico/sala-espera', true],
    ['12-nueva-consulta', '/medico/consulta/nueva', true],
    ['13-pacientes', '/medico/pacientes', true],
    ['14-cobros', '/medico/cobros', true],
    ['15-asistentes', '/medico/asistentes', true],
    ['16-reportes', '/medico/reportes', true],
    ['17-cuenta', '/cuenta', true]
  ];

  for (const size of [['pc', 1280, 800], ['cel', 390, 844]]) {
    it(`pantallas (${size[0]})`, () => {
      cy.viewport(size[1], size[2]);
      for (const [name, path, auth] of pages) {
        const saved = session;
        if (!auth) session = null;
        visitAs(path);
        session = saved;
        shot(`${size[0]}-${name}`);
      }
      cy.request({ url: `${api()}/doctors/me`, headers: { Authorization: `Bearer ${session.token}` }, failOnStatusCode: false })
        .then((r) => {
          const slug = r.body?.data?.publicSlug || r.body?.data?.profile?.publicSlug;
          if (slug) { visitAs(`/dr/${slug}`); shot(`${size[0]}-18-pagina-publica`); }
        });
    });
  }
});
