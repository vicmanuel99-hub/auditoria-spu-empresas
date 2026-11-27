/* ============================================================================
 * app.js — Interfaz, parser Excel/CSV, filtros por columna, ordenamiento,
 *          modal réplica Contador CAT (SPU) + Feedback lateral y exportación
 * ============================================================================ */
(function () {
  'use strict';

  const state = {
    allRecords: [],
    filteredRecords: [],
    loadedFiles: [],
    serviceTab: 'ALL',
    activeView: 'calls',
    globalSearch: '',
    onlyGraves: false,
    activeRuleCode: '',
    colFilters: {
      idx: '', operador: '', fecha: '', servicio: '', origen: '',
      abonado: '', cliente: '', motivo: '', accion: '', ticket: '',
      tiempo: '', scoreRange: ''
    },
    sortCol: 'score',
    sortDir: 'asc', // por defecto muestra primero los peores % para auditar rápido
    opSortCol: 'avgScore',
    opSortDir: 'desc',
    page: 1,
    pageSize: 100,
    activeModalRecordId: null
  };

  // Helpers DOM
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function showStatus(msg, type = 'info') {
    const el = $('status-banner');
    $('status-text').textContent = msg;
    el.className = `status-banner show ${type}`;
  }

  function hideStatus() {
    $('status-banner').className = 'status-banner';
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function parseDateStr(v) {
    if (v instanceof Date && !isNaN(v.getTime())) {
      const dd = String(v.getDate()).padStart(2, '0');
      const mm = String(v.getMonth() + 1).padStart(2, '0');
      const yyyy = v.getFullYear();
      const hh = String(v.getHours()).padStart(2, '0');
      const mi = String(v.getMinutes()).padStart(2, '0');
      const ss = String(v.getSeconds()).padStart(2, '0');
      return { str: `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`, ms: v.getTime() };
    }
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      // Fecha serial de Excel
      const utcDays = Math.floor(v - 25569);
      const frac = v - Math.floor(v);
      const ms = Math.round((utcDays * 86400 + frac * 86400) * 1000);
      return parseDateStr(new Date(ms));
    }
    const s = String(v == null ? '' : v).trim();
    if (!s) return { str: '', ms: 0 };
    // DD/MM/YYYY HH:mm:ss
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const d = parseInt(m[1], 10);
      const mo = parseInt(m[2], 10) - 1;
      let y = parseInt(m[3], 10);
      if (y < 100) y += 2000;
      const h = parseInt(m[4] || '0', 10);
      const mi = parseInt(m[5] || '0', 10);
      const sc = parseInt(m[6] || '0', 10);
      return { str: s, ms: new Date(y, mo, d, h, mi, sc).getTime() };
    }
    const parsed = Date.parse(s);
    return { str: s, ms: isNaN(parsed) ? 0 : parsed };
  }

  // Mapeo flexible de las 37 columnas del Excel/CSV SPU
  function normalizeHeaderKey(h) {
    return String(h == null ? '' : h)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function mapRawRow(rawObj) {
    const idx = {};
    for (const k of Object.keys(rawObj)) {
      const nk = normalizeHeaderKey(k);
      if (nk) idx[nk] = rawObj[k];
    }
    const get = (...keys) => {
      for (const k of keys) {
        if (idx[k] !== undefined && idx[k] !== null && String(idx[k]).trim() !== '') return idx[k];
      }
      return '';
    };
    return {
      usuario: get('usuario', 'idusuario', 'agente'),
      nombre: get('nombre', 'operador', 'nombreoperador'),
      fechaInicio: get('fechainicio', 'inicio', 'fecha'),
      fechaFin: get('fechafin', 'fin'),
      tipoCliente: get('tipocliente'),
      servicio: get('servicio'),
      origen: get('origen'),
      skill: get('skill'),
      abonado: get('nabonado', 'noabonado', 'abonado', 'numabonado'),
      llamante: get('nllamante', 'nollamante', 'llamante'),
      contacto: get('ncontacto', 'nocontacto', 'contacto'),
      ce: get('nce', 'noce', 'ce', 'numce'),
      idFiscal: get('idfiscal', 'cif', 'nif', 'cifnif'),
      codAtos: get('codatos'),
      fechaAtos: get('fechaatos'),
      nombreCliente: get('nombrecliente', 'cliente'),
      motivo: get('motivo'),
      subMotivo: get('submotivo'),
      desco: get('desco'),
      tipoCaso: get('tipocaso'),
      accion: get('accion'),
      solucion: get('solucion'),
      heco: get('heco'),
      incidencia: get('nincidencia', 'noincidencia', 'incidencia', 'numincidencia'),
      idEmpresa: get('idempresa'),
      codCliente: get('codcliente', 'codigocliente'),
      comentario: get('comentario', 'comentarios', 'observaciones'),
      actEspecial: get('actespecial'),
      trIndebida: get('trindebida'),
      broadSoft: get('broadsoft'),
      m365: get('m365'),
      unify: get('unify'),
      hecoComercial: get('hecocomercial'),
      hecoMigedi: get('hecomigedi'),
      cpsa: get('cpsa'),
      tiempo: get('tiempo', 'duracion')
    };
  }

  function processRows(rawRows, fileLabels) {
    const records = [];
    let counter = 0;
    for (const raw of rawRows) {
      const mapped = raw._alreadyMapped ? raw : mapRawRow(raw);
      if (!mapped.servicio && !mapped.comentario && !mapped.motivo && !mapped.nombre) continue;
      counter++;
      const dt = parseDateStr(mapped.fechaInicio);
      const audit = window.SPUAuditor.auditCall(mapped);
      const hallazgosSort = audit.graveCount * 1000 + audit.mediaCount * 100 + audit.leveCount * 10;
      const searchBlob = window.SPUAuditor.norm([
        mapped.usuario, mapped.nombre, dt.str, mapped.servicio, mapped.origen,
        mapped.abonado, mapped.llamante, mapped.contacto, mapped.ce, mapped.codCliente,
        mapped.nombreCliente, mapped.idFiscal, mapped.motivo, mapped.subMotivo,
        mapped.accion, mapped.heco, mapped.incidencia, audit.ticketDisplay,
        mapped.comentario, audit.summaryText
      ].join(' '));

      records.push({
        id: counter,
        idx: counter,
        raw: mapped,
        operador: audit.operador,
        usuario: String(mapped.usuario || ''),
        fechaStr: dt.str,
        fechaMs: dt.ms,
        servicio: String(mapped.servicio || '').toUpperCase() || '—',
        origen: String(mapped.origen || '').toUpperCase() || '—',
        abonado: String(mapped.abonado || ''),
        ce: String(mapped.ce || ''),
        codCliente: String(mapped.codCliente || ''),
        nombreCliente: String(mapped.nombreCliente || ''),
        idFiscal: String(mapped.idFiscal || ''),
        motivo: String(mapped.motivo || ''),
        subMotivo: String(mapped.subMotivo || ''),
        accion: String(mapped.accion || ''),
        ticketDisplay: audit.ticketDisplay,
        ticketSource: audit.ticketSource,
        tiempoSeconds: audit.tiempoSeconds,
        hallazgosSort,
        score: audit.score,
        audit,
        searchBlob
      });
    }

    state.allRecords = records;
    state.loadedFiles = fileLabels;
    state.page = 1;
    state.activeModalRecordId = null;
    closeSpuModal();

    populateSelectFilters();
    renderLoadedChips();
    applyFiltersAndRender();
    $('btn-export').disabled = records.length === 0;
    $('dropzone').classList.toggle('compact', records.length > 0);
  }

  function populateSelectFilters() {
    const fillSelect = (col, values) => {
      const sel = document.querySelector(`.col-filter[data-col="${col}"]`);
      if (!sel) return;
      const cur = state.colFilters[col] || '';
      const sorted = Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));
      sel.innerHTML = `<option value="">Todos (${sorted.length})</option>` +
        sorted.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
      sel.value = sorted.includes(cur) ? cur : '';
      state.colFilters[col] = sel.value;
    };

    fillSelect('operador', state.allRecords.map(r => r.operador));
    fillSelect('servicio', state.allRecords.map(r => r.servicio));
    fillSelect('origen', state.allRecords.map(r => r.origen));
    fillSelect('motivo', state.allRecords.map(r => r.motivo));
    fillSelect('accion', state.allRecords.map(r => r.accion));
  }

  function renderLoadedChips() {
    const wrap = $('loaded-files-chips');
    if (state.loadedFiles.length === 0) {
      wrap.innerHTML = '<span class="file-chip">Sin archivos cargados aún</span>';
      return;
    }
    wrap.innerHTML = state.loadedFiles.map(f => `<span class="file-chip">📄 ${esc(f)}</span>`).join('');
  }

  function matchesServiceTab(r) {
    if (state.serviceTab === 'ALL') return true;
    if (state.serviceTab === 'MFE') return r.audit.flags.isMFE;
    if (state.serviceTab === 'ATEMP') return r.audit.flags.isATEMP;
    if (state.serviceTab === 'MOV') return r.audit.flags.isMOV;
    return true;
  }

  function applyFiltersAndRender() {
    const N = window.SPUAuditor.norm;
    const gq = N(state.globalSearch);
    const cf = state.colFilters;

    $('cnt-all').textContent = state.allRecords.length;
    $('cnt-mfe').textContent = state.allRecords.filter(r => r.audit.flags.isMFE).length;
    $('cnt-atemp').textContent = state.allRecords.filter(r => r.audit.flags.isATEMP).length;
    $('cnt-mov').textContent = state.allRecords.filter(r => r.audit.flags.isMOV).length;

    const filtered = state.allRecords.filter(r => {
      if (!matchesServiceTab(r)) return false;
      if (state.onlyGraves && r.audit.graveCount === 0) return false;
      if (state.activeRuleCode && !r.audit.findings.some(f => f.code === state.activeRuleCode)) return false;
      if (gq && !r.searchBlob.includes(gq)) return false;

      if (cf.idx && !String(r.idx).includes(cf.idx.trim())) return false;
      if (cf.operador && r.operador !== cf.operador) return false;
      if (cf.fecha && !N(r.fechaStr).includes(N(cf.fecha))) return false;
      if (cf.servicio && r.servicio !== cf.servicio) return false;
      if (cf.origen && r.origen !== cf.origen) return false;
      if (cf.abonado) {
        const q = N(cf.abonado);
        if (!N(`${r.abonado} ${r.ce} ${r.codCliente} ${r.raw.contacto}`).includes(q)) return false;
      }
      if (cf.cliente) {
        const q = N(cf.cliente);
        if (!N(`${r.nombreCliente} ${r.idFiscal}`).includes(q)) return false;
      }
      if (cf.motivo && r.motivo !== cf.motivo) return false;
      if (cf.accion && r.accion !== cf.accion) return false;
      if (cf.ticket && !N(`${r.ticketDisplay} ${r.raw.incidencia} ${r.raw.heco}`).includes(N(cf.ticket))) return false;

      if (cf.tiempo) {
        const t = r.tiempoSeconds;
        if (cf.tiempo === '<=15' && !(t > 0 && t <= 15)) return false;
        if (cf.tiempo === '16-120' && !(t >= 16 && t <= 120)) return false;
        if (cf.tiempo === '121-480' && !(t >= 121 && t <= 480)) return false;
        if (cf.tiempo === '>480' && !(t > 480)) return false;
      }

      if (cf.scoreRange && r.audit.nivelKey !== cf.scoreRange) return false;
      return true;
    });

    const col = state.sortCol;
    const dir = state.sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      const va = a[col];
      const vb = b[col];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va || '').localeCompare(String(vb || ''), 'es', { numeric: true }) * dir;
    });

    state.filteredRecords = filtered;
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;

    renderKPIs(filtered);
    renderActiveRuleChip();
    renderCallsTable();
    renderOperatorsTable();
    renderAnalytics();
  }

  function renderKPIs(list) {
    const n = list.length;
    const ops = new Set(list.map(r => r.operador)).size;
    const exc = list.filter(r => r.audit.nivelKey === 'excelente').length;
    const acep = list.filter(r => r.audit.nivelKey === 'aceptable').length;
    const mej = list.filter(r => r.audit.nivelKey === 'mejorable').length;
    const crit = list.filter(r => r.audit.nivelKey === 'critico').length;
    const graves = list.filter(r => r.audit.graveCount > 0).length;
    const avg = n ? Math.round((list.reduce((s, r) => s + r.score, 0) / n) * 10) / 10 : null;

    const pct = v => (n ? `${Math.round((v / n) * 100)}% del filtro` : '0%');
    $('kpi-total').textContent = n.toLocaleString('es-PE');
    $('kpi-operators').textContent = `${ops} operador${ops === 1 ? '' : 'es'}`;
    $('kpi-avg').textContent = avg !== null ? `${avg}%` : '—';
    $('kpi-avg-sub').textContent = avg === null ? 'Escala 0% – 100%' : (avg >= 85 ? 'Nivel excelente' : avg >= 70 ? 'Nivel aceptable' : avg >= 50 ? 'Requiere mejora' : 'Nivel crítico');
    $('kpi-exc').textContent = exc.toLocaleString('es-PE');
    $('kpi-exc-pct').textContent = pct(exc);
    $('kpi-acep').textContent = acep.toLocaleString('es-PE');
    $('kpi-acep-pct').textContent = pct(acep);
    $('kpi-mej').textContent = mej.toLocaleString('es-PE');
    $('kpi-mej-pct').textContent = pct(mej);
    $('kpi-crit').textContent = crit.toLocaleString('es-PE');
    $('kpi-crit-pct').textContent = pct(crit);
    $('kpi-graves').textContent = graves.toLocaleString('es-PE');
  }

  function renderActiveRuleChip() {
    const chip = $('active-rule-chip');
    if (!state.activeRuleCode) {
      chip.classList.add('hidden');
      chip.textContent = '';
      return;
    }
    chip.classList.remove('hidden');
    chip.innerHTML = `Filtro fallo: ${esc(state.activeRuleCode)} <span style="cursor:pointer;margin-left:4px;">✕</span>`;
  }

  function servicePill(srv) {
    if (srv === 'MFE' || srv === 'MFD') return `<span class="pill pill-mfe">${esc(srv)}</span>`;
    if (srv === 'ATEMP') return `<span class="pill pill-atemp">ATEMP</span>`;
    if (srv.includes('MOV')) return `<span class="pill pill-mov">${esc(srv)}</span>`;
    return `<span class="pill pill-origen-in">${esc(srv)}</span>`;
  }

  function extractTimeOnly(dtStr) {
    const m = String(dtStr || '').match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
    return m ? m[1] : String(dtStr || '');
  }

  function catField(label, val, opts = {}) {
    const v = String(val == null ? '' : val).trim();
    const cls = ['cat-val'];
    if (!v) cls.push('empty');
    if (opts.bold) cls.push('bold');
    if (opts.left) cls.push('left');
    if (opts.warn) cls.push('warn-field');
    return `
      <div class="cat-kv-row">
        <div class="cat-lbl" title="${esc(label)}">${esc(label)}</div>
        <div class="${cls.join(' ')}" title="${esc(v)}">${esc(v || '—')}${opts.caret && v ? '<span style="opacity:.8;font-size:10px;margin-left:4px;">▾</span>' : ''}</div>
      </div>
    `;
  }

  function openSpuModal(recordId) {
    const list = state.filteredRecords;
    const idxInList = list.findIndex(x => x.id === recordId);
    const r = idxInList >= 0 ? list[idxInList] : state.allRecords.find(x => x.id === recordId);
    if (!r) return;

    state.activeModalRecordId = r.id;
    const a = r.audit;
    const raw = r.raw;

    $('spu-modal-title').textContent = `Contador CAT · Registro #${r.idx} — ${r.operador}`;
    $('spu-modal-pos').textContent = idxInList >= 0 ? `${idxInList + 1} / ${list.length}` : `#${r.idx}`;
    $('btn-spu-prev').disabled = idxInList <= 0;
    $('btn-spu-next').disabled = idxInList < 0 || idxInList >= list.length - 1;

    const inicioHora = extractTimeOnly(raw.fechaInicio);
    const finHora = extractTimeOnly(raw.fechaFin);
    const rangoHora = inicioHora && finHora
      ? `${inicioHora} - ${finHora} (${r.tiempoSeconds} seg.)`
      : `${r.fechaStr || '—'} (${r.tiempoSeconds} seg.)`;

    const skillLabel = raw.skill
      ? `${raw.skill} ${r.servicio === 'ATEMP' ? 'Atención Empresas' : r.servicio === 'MFE' || r.servicio === 'MFD' ? 'MFE Centralita' : r.servicio}`
      : r.servicio;

    const activeChecks = [];
    if (a.flags.isBroadSoft) activeChecks.push('BroadSoft');
    if (a.flags.isUnify) activeChecks.push('Unify');
    if (String(raw.m365) === '1') activeChecks.push('M365');
    if (String(raw.actEspecial) === '1') activeChecks.push('Act. Especial');
    if (String(raw.trIndebida) === '1') activeChecks.push('Tr. Indebida');
    if (raw.tipoCliente) activeChecks.push(raw.tipoCliente);
    if (a.flags.isPET) activeChecks.push('PET');
    if (a.flags.isCEX) activeChecks.push('CEX');

    const failCodes = new Set(a.negativeFindings.map(f => f.code));
    const warnNombre = failCodes.has('NOMBRE_VACIO') || failCodes.has('NOMBRE_BASURA') || failCodes.has('NOMBRE_INCORRECTO');
    const warnCe = failCodes.has('CE_VACIO') || failCodes.has('CE_MOVIL_TRUCO') || failCodes.has('CE_FORMATO');
    const warnCodCli = failCodes.has('COD_CLI_VACIO') || failCodes.has('COD_CLI_FALSO') || failCodes.has('COD_CLI_TRUNCADO_TEL') || failCodes.has('COD_CLI_TRUNCADO_SAM');
    const warnInc = failCodes.has('EVASION_SAM_ACCION') || failCodes.has('SAM_SIN_COLUMNA') || failCodes.has('EVASION_AVERIA_SIN_CODIGO') || failCodes.has('AVERIA_SIN_CODIGO') || failCodes.has('ACCION_AVERIA_SIN_INC') || failCodes.has('REC_SIN_COLUMNA') || failCodes.has('PET_SIN_COLUMNA') || failCodes.has('INDICO_SIN_COLUMNA');
    const warnHeco = failCodes.has('HECO_SIN_COLUMNA') || failCodes.has('HECO_EN_COL_ERRONEA');

    const sevRank = { grave: 0, media: 1, leve: 2 };
    const negs = [...a.negativeFindings].sort((x, y) => (sevRank[x.severity] ?? 3) - (sevRank[y.severity] ?? 3));
    const positives = a.findings.filter(f => f.points >= 0);

    const totalLost = negs.reduce((s, f) => s + Math.abs(f.points), 0);
    const rawCalc = 100 - totalLost;
    const capApplied = (a.graveCount >= 2 && rawCalc > 52) || (a.graveCount === 1 && rawCalc > 74);

    const negHtml = negs.length === 0
      ? `<div class="check-item ok"><div><div class="check-title">✅ Sin faltas atribuidas</div><div class="check-desc">Esta llamada cumple correctamente los criterios operativos evaluados para ${esc(r.servicio)}.</div></div><div class="check-pts">100%</div></div>`
      : negs.map(f => {
          const icon = f.severity === 'grave' ? '🚨' : f.severity === 'media' ? '⚠️' : 'ℹ️';
          const sevBadge = f.severity === 'grave' ? 'FALTA GRAVE' : f.severity === 'media' ? 'ALERTA MEDIA' : 'AVISO LEVE';
          return `
            <div class="check-item ${f.severity}">
              <div>
                <div style="margin-bottom:3px;"><span class="fchip ${f.severity}" style="font-size:10px;padding:1px 6px;">${sevBadge} · ${esc(f.category)}</span></div>
                <div class="check-title">${icon} ${esc(f.title.replace(/^🚨\s*/, ''))}</div>
                <div class="check-desc">${esc(f.detail)}</div>
              </div>
              <div class="check-pts">${f.points}%</div>
            </div>
          `;
        }).join('');

    const posHtml = positives.map(f => {
      const icon = f.severity === 'ok' ? '✅' : '💡';
      return `
        <div class="check-item ${f.severity === 'ok' ? 'ok' : ''}">
          <div>
            <div class="check-title">${icon} ${esc(f.title)}</div>
            <div class="check-desc">${esc(f.detail)}</div>
          </div>
          <div class="check-pts">${f.severity === 'ok' ? 'OK' : 'Info'}</div>
        </div>
      `;
    }).join('');

    const initials = (r.operador || 'OP').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

    $('spu-modal-body').innerHTML = `
      <!-- IZQUIERDA: INTERFAZ RÉPLICA CONTADOR CAT (SPU) -->
      <div class="cat-window">
        <div class="cat-titlebar">
          <div class="cat-titlebar-left">
            <span class="cat-phone-badge">📞</span>
            <span>Contador CAT</span>
          </div>
          <span style="font-size:11px;color:#6b7280;">Vista SPU · Solo lectura</span>
        </div>

        <div class="cat-body">
          <div class="cat-agent-col">
            <div class="cat-avatar-box">
              <div class="cat-avatar-circle">${esc(initials)}</div>
            </div>
            <div class="cat-agent-name">${esc(r.operador)}</div>
            <div class="cat-agent-id">ID: ${esc(r.usuario || '—')}</div>
          </div>

          <div class="cat-main-col">
            <div class="cat-top-strip">
              <div class="cat-purple-box caret" title="Servicio">${esc(r.servicio)}</div>
              <div class="cat-purple-box caret" title="Origen">${esc(r.origen)}</div>
              <div class="cat-purple-box caret" title="Skill">${esc(skillLabel)}</div>
              <div class="cat-purple-box time-box" title="Horario y duración">${esc(rangoHora)}</div>
            </div>

            <div class="cat-fields-grid">
              <!-- Campos izquierda SPU -->
              <div class="cat-kv-list">
                ${catField('Nº Abonado', raw.abonado, { bold: true })}
                ${catField('Nº Llamante', raw.llamante)}
                ${catField('Nº Contacto', raw.contacto)}
                ${catField('Nº CE', raw.ce, { warn: warnCe })}
                ${catField('NIF/CIF', raw.idFiscal)}
                ${catField('Código ATOS', raw.codAtos)}
                ${catField('F. Creac. ATOS', raw.fechaAtos)}
                ${catField('Cod. Cliente', raw.codCliente, { warn: warnCodCli })}
                ${catField('Nombre', raw.nombreCliente, { warn: warnNombre })}
              </div>

              <!-- Comentario central morado SPU -->
              <div class="cat-comment-box">${esc(raw.comentario || '(Sin comentario registrado en SPU)')}</div>

              <!-- Campos derecha SPU -->
              <div class="cat-kv-list">
                ${catField('Tipo Cliente', raw.tipoCliente)}
                ${catField('Checks', activeChecks.join(', '), { left: true })}
                ${catField('Motivo', raw.motivo, { left: true, caret: true })}
                ${catField('SubMotivo', raw.subMotivo, { left: true, caret: true })}
                ${catField('Desco', raw.desco, { left: true, caret: true })}
                ${catField('Tipo Caso', raw.tipoCaso, { left: true, caret: true })}
                ${catField('Acción', raw.accion, { left: true, caret: true })}
                ${catField('Solución', raw.solucion, { left: true, caret: true })}

                <div class="cat-bottom-tickets">
                  <div class="cat-mini-field">
                    <div class="cat-lbl">Nº Incidencia</div>
                    <div class="cat-val ${raw.incidencia ? '' : 'empty'} ${warnInc ? 'warn-field' : ''}" title="${esc(raw.incidencia)}">${esc(raw.incidencia || '—')}</div>
                  </div>
                  <div class="cat-mini-field">
                    <div class="cat-lbl">HECO</div>
                    <div class="cat-val ${raw.heco ? '' : 'empty'} ${warnHeco ? 'warn-field' : ''}" title="${esc(raw.heco)}">${esc(raw.heco || '—')}</div>
                  </div>
                  <div class="cat-mini-field">
                    <div class="cat-lbl">Id Empresa</div>
                    <div class="cat-val ${raw.idEmpresa ? '' : 'empty'}" title="${esc(raw.idEmpresa)}">${esc(raw.idEmpresa || '—')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="cat-footer-bar">
          <div class="cat-checks-inline">
            <span>Etiquetas SPU:</span>
            ${activeChecks.length ? activeChecks.map(c => `<span class="cat-check-tag">${esc(c)}</span>`).join('') : '<span style="color:#6b7280;">Estándar</span>'}
          </div>
          <span style="font-size:11px;color:#4b5563;">Campos en rojo indican omisión o dato inválido</span>
        </div>
      </div>

      <!-- DERECHA: FEEDBACK DE AUDITORÍA -->
      <div class="feedback-panel">
        <div class="feedback-head">
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text-light);">Feedback de Auditoría</div>
            <div style="font-size:14px;font-weight:800;color:var(--text);">${esc(a.nivel)} · ${negs.length === 0 ? 'Sin faltas' : `${negs.length} hallazgo${negs.length > 1 ? 's' : ''}`}</div>
          </div>
          <div class="feedback-score-big">
            <span class="eff-badge ${a.nivelKey}" style="font-size:16px;padding:6px 14px;">${r.score}%</span>
          </div>
        </div>

        <div class="feedback-body">
          <div class="feedback-formula">
            <span><strong>Cálculo:</strong> Base 100% ${totalLost > 0 ? `− ${totalLost}% en deducciones` : '(sin deducciones)'}${capApplied ? ` → tope ${a.graveCount >= 2 ? '≤52%' : '≤74%'} por Falta Grave` : ''}</span>
            <span class="mono" style="font-weight:800;">= ${r.score}%</span>
          </div>

          <div class="feedback-section-title">
            <span>Por qué se atribuyen faltas</span>
            <span class="mono" style="font-size:11px;">${a.graveCount}G · ${a.mediaCount}M · ${a.leveCount}L</span>
          </div>
          <div class="checklist">${negHtml}</div>

          ${positives.length > 0 ? `
            <div class="feedback-section-title" style="margin-top:4px;">
              <span>Validaciones correctas / Exenciones</span>
            </div>
            <div class="checklist">${posHtml}</div>
          ` : ''}
        </div>
      </div>
    `;

    $('spu-modal').classList.add('open');
  }

  function closeSpuModal() {
    state.activeModalRecordId = null;
    $('spu-modal').classList.remove('open');
  }

  function stepSpuModal(delta) {
    if (state.activeModalRecordId == null) return;
    const list = state.filteredRecords;
    const idx = list.findIndex(x => x.id === state.activeModalRecordId);
    if (idx < 0) return;
    const next = list[idx + delta];
    if (next) openSpuModal(next.id);
  }

  function copyCurrentFeedback() {
    const r = state.allRecords.find(x => x.id === state.activeModalRecordId);
    if (!r) return;
    const a = r.audit;
    const lines = [
      `Auditoría SPU — ${r.operador} (${r.servicio} | ${r.fechaStr})`,
      `Abonado: ${r.abonado || '—'} | Cliente: ${r.nombreCliente || '—'} | Acción: ${r.accion || '—'}`,
      `% Eficacia: ${r.score}% (${a.nivel})`,
      ''
    ];
    if (a.negativeFindings.length === 0) {
      lines.push('✅ Sin faltas: cumple correctamente la operativa SPU.');
    } else {
      lines.push('Faltas / oportunidades detectadas:');
      for (const f of a.negativeFindings) {
        lines.push(`- [${f.severity.toUpperCase()} ${f.points}%] ${f.title.replace(/^🚨\s*/, '')}: ${f.detail}`);
      }
    }
    const text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showStatus('📋 Feedback copiado al portapapeles, listo para pegar al operador.', 'ok');
      }).catch(() => {
        showStatus('No se pudo copiar automáticamente; selecciona el texto manualmente.', 'warn');
      });
    }
  }

  function renderCallsTable() {
    const tbody = $('calls-tbody');
    const list = state.filteredRecords;
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    const start = (state.page - 1) * state.pageSize;
    const slice = list.slice(start, start + state.pageSize);

    $('filtered-summary').innerHTML = `Mostrando <strong>${slice.length}</strong> de <strong>${total.toLocaleString('es-PE')}</strong> llamadas filtradas (${state.allRecords.length.toLocaleString('es-PE')} totales) · <em>Haz clic en cualquier fila para abrir el SPU y su feedback</em>`;
    $('page-info').textContent = `Página ${state.page} de ${totalPages}`;
    $('btn-prev').disabled = state.page <= 1;
    $('btn-next').disabled = state.page >= totalPages;

    document.querySelectorAll('#calls-table thead tr.header-row th[data-sort]').forEach(th => {
      const key = th.dataset.sort;
      const isSorted = key === state.sortCol;
      th.classList.toggle('sorted', isSorted);
      const ind = th.querySelector('.sort-ind');
      if (ind) ind.textContent = isSorted ? (state.sortDir === 'asc' ? '↑' : '↓') : '⇅';
    });

    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="12" class="empty-state">${state.allRecords.length === 0 ? 'Sube tu archivo Excel/CSV del SPU o pulsa <strong>⚡ Cargar Demo</strong> para iniciar la auditoría.' : 'Ninguna llamada coincide con los filtros activos.'}</td></tr>`;
      return;
    }

    const html = [];
    for (const r of slice) {
      const a = r.audit;
      const ceExtra = r.ce ? `CE: ${r.ce}` : (r.codCliente ? `Cod: ${r.codCliente}` : (a.flags.isUnify ? 'Unify' : ''));
      const ticketCls = r.ticketSource === 'solo-texto' ? 'ticket-pill solo-texto' : 'ticket-pill';
      const ticketTitle = r.ticketSource === 'solo-texto' ? 'Detectado solo en comentario (falta en columna SPU)' : '';
      const graveMark = a.graveCount > 0 ? `<span class="table-grave-dot" title="${a.graveCount} Falta(s) Grave(s) — clic para ver detalle">🚨</span>` : '';

      html.push(`
        <tr class="data-row" data-row-id="${r.id}" title="Clic para abrir vista SPU + Feedback">
          <td class="mono" style="color:var(--text-light);font-size:11.5px;">${r.idx}</td>
          <td>
            <div class="cell-main" title="${esc(r.operador)}">${esc(r.operador)}</div>
            <div class="cell-sub mono">${esc(r.usuario || '—')}</div>
          </td>
          <td class="mono" style="font-size:11.5px;white-space:nowrap;">${esc(r.fechaStr || '—')}</td>
          <td>${servicePill(r.servicio)}</td>
          <td><span class="pill ${a.flags.isOutbound ? 'pill-origen-out' : 'pill-origen-in'}">${esc(r.origen)}</span></td>
          <td>
            <div class="cell-main mono" style="font-size:12px;">${esc(r.abonado || '—')}</div>
            <div class="cell-sub mono">${esc(ceExtra)}</div>
          </td>
          <td>
            <div class="cell-main" title="${esc(r.nombreCliente)}">${esc(r.nombreCliente || '—')}</div>
            <div class="cell-sub mono">${esc(r.idFiscal || '—')}</div>
          </td>
          <td>
            <div class="cell-main" title="${esc(r.motivo)}">${esc(r.motivo || '—')}</div>
            <div class="cell-sub" title="${esc(r.subMotivo)}">${esc(r.subMotivo || '—')}</div>
          </td>
          <td><div class="cell-main" style="max-width:145px;" title="${esc(r.accion)}">${esc(r.accion || '—')}</div></td>
          <td><span class="${ticketCls}" title="${esc(ticketTitle)}">${esc(r.ticketDisplay)}</span></td>
          <td class="mono" style="white-space:nowrap;">${formatDuration(r.tiempoSeconds)}</td>
          <td class="eff-cell">
            <span class="eff-badge ${a.nivelKey}">${r.score}%${graveMark}</span>
            <div class="eff-bar-track"><div class="eff-bar-fill ${a.nivelKey}" style="width:${r.score}%"></div></div>
          </td>
        </tr>
      `);
    }

    tbody.innerHTML = html.join('');
  }

  function renderOperatorsTable() {
    const tbody = $('ops-tbody');
    const list = state.filteredRecords;
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" class="empty-state">No hay datos para mostrar el ranking de operadores.</td></tr>';
      return;
    }

    const byOp = new Map();
    for (const r of list) {
      const k = r.operador;
      if (!byOp.has(k)) {
        byOp.set(k, {
          operador: k, usuario: r.usuario, total: 0, sumScore: 0,
          excCount: 0, critCount: 0, gravesCount: 0,
          servicios: new Set(), issueCounts: new Map()
        });
      }
      const o = byOp.get(k);
      o.total++;
      o.sumScore += r.score;
      if (r.audit.nivelKey === 'excelente') o.excCount++;
      if (r.audit.nivelKey === 'critico') o.critCount++;
      o.gravesCount += r.audit.graveCount;
      o.servicios.add(r.servicio);
      for (const f of r.audit.negativeFindings) {
        const lbl = f.title.replace(/^🚨\s*/, '');
        o.issueCounts.set(lbl, (o.issueCounts.get(lbl) || 0) + 1);
      }
    }

    const rows = Array.from(byOp.values()).map(o => {
      const avgScore = Math.round((o.sumScore / o.total) * 10) / 10;
      const excPct = Math.round((o.excCount / o.total) * 100);
      let topIssue = 'Sin fallos recurrentes';
      let topCnt = 0;
      for (const [k, v] of o.issueCounts.entries()) {
        if (v > topCnt) { topCnt = v; topIssue = `${k} (${v})`; }
      }
      const nivelKey = avgScore >= 85 ? 'excelente' : avgScore >= 70 ? 'aceptable' : avgScore >= 50 ? 'mejorable' : 'critico';
      return {
        ...o,
        avgScore,
        excPct,
        nivelKey,
        topIssue,
        serviciosStr: Array.from(o.servicios).sort().join(', ')
      };
    });

    const col = state.opSortCol;
    const dir = state.opSortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const va = a[col], vb = b[col];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va || '').localeCompare(String(vb || ''), 'es') * dir;
    });

    document.querySelectorAll('#ops-table thead th[data-opsort]').forEach(th => {
      const isSorted = th.dataset.opsort === col;
      th.classList.toggle('sorted', isSorted);
      const ind = th.querySelector('.sort-ind');
      if (ind) ind.textContent = isSorted ? (state.opSortDir === 'asc' ? '↑' : '↓') : '⇅';
    });

    tbody.innerHTML = rows.map(o => `
      <tr class="data-row">
        <td><strong>${esc(o.operador)}</strong></td>
        <td class="mono">${esc(o.usuario || '—')}</td>
        <td class="mono"><strong>${o.total}</strong></td>
        <td>${esc(o.serviciosStr)}</td>
        <td><span class="fchip ok">${o.excCount} (${o.excPct}%)</span></td>
        <td>${o.critCount > 0 ? `<span class="fchip grave">${o.critCount}</span>` : '0'}</td>
        <td>${o.gravesCount > 0 ? `<span class="fchip grave">🚨 ${o.gravesCount}</span>` : '0'}</td>
        <td style="font-size:12px;color:var(--text-muted);">${esc(o.topIssue)}</td>
        <td><button class="btn btn-outline btn-sm btn-filter-op" data-op="${esc(o.operador)}">Ver llamadas →</button></td>
        <td class="eff-cell">
          <span class="eff-badge ${o.nivelKey}">${o.avgScore}%</span>
          <div class="eff-bar-track"><div class="eff-bar-fill ${o.nivelKey}" style="width:${o.avgScore}%"></div></div>
        </td>
      </tr>
    `).join('');
  }

  function renderAnalytics() {
    const list = state.filteredRecords;
    const topEl = $('top-issues-list');
    const srvEl = $('service-breakdown-list');

    if (list.length === 0) {
      topEl.innerHTML = '<div class="empty-state">Sin datos para analizar.</div>';
      srvEl.innerHTML = '<div class="empty-state">Sin datos para analizar.</div>';
      return;
    }

    const issueMap = new Map();
    for (const r of list) {
      for (const f of r.audit.negativeFindings) {
        if (!issueMap.has(f.code)) {
          issueMap.set(f.code, { code: f.code, title: f.title, severity: f.severity, category: f.category, count: 0 });
        }
        issueMap.get(f.code).count++;
      }
    }

    const topIssues = Array.from(issueMap.values()).sort((a, b) => b.count - a.count).slice(0, 14);
    const maxCount = topIssues[0] ? topIssues[0].count : 1;

    topEl.innerHTML = topIssues.length === 0
      ? '<div class="empty-state">🎉 No se detectaron incumplimientos en el filtro actual.</div>'
      : topIssues.map(it => {
          const pctCalls = Math.round((it.count / list.length) * 100);
          const barW = Math.max(4, Math.round((it.count / maxCount) * 100));
          return `
            <div class="bar-row" data-rule-code="${esc(it.code)}">
              <div class="bar-top">
                <span><span class="fchip ${it.severity}" style="margin-right:6px;">${it.severity.toUpperCase()}</span><strong>${esc(it.title)}</strong></span>
                <span class="mono"><strong>${it.count}</strong> (${pctCalls}%)</span>
              </div>
              <div class="bar-track"><div class="bar-fill ${it.severity}" style="width:${barW}%"></div></div>
            </div>
          `;
        }).join('');

    const srvGroups = [
      { key: 'MFE', label: 'MFE / MFD (Centralita BroadSoft)', match: r => r.audit.flags.isMFE },
      { key: 'ATEMP', label: 'ATEMP (Fibra Empresas)', match: r => r.audit.flags.isATEMP },
      { key: 'MOV', label: 'MOV. EMP. (Móviles Empresas)', match: r => r.audit.flags.isMOV }
    ];

    srvEl.innerHTML = srvGroups.map(g => {
      const rows = list.filter(g.match);
      if (rows.length === 0) return '';
      const avg = Math.round((rows.reduce((s, r) => s + r.score, 0) / rows.length) * 10) / 10;
      const graves = rows.filter(r => r.audit.graveCount > 0).length;
      const nivelKey = avg >= 85 ? 'excelente' : avg >= 70 ? 'aceptable' : avg >= 50 ? 'mejorable' : 'critico';
      return `
        <div class="bar-row" data-srv-jump="${g.key}">
          <div class="bar-top">
            <span><strong>${g.label}</strong> <span style="color:var(--text-light);">(${rows.length} llamadas · ${graves} con grave)</span></span>
            <span class="eff-badge ${nivelKey}" style="font-size:12px;padding:2px 9px;">${avg}%</span>
          </div>
          <div class="bar-track"><div class="eff-bar-fill ${nivelKey}" style="width:${avg}%"></div></div>
        </div>
      `;
    }).join('') || '<div class="empty-state">Sin desglose disponible.</div>';
  }

  // Lectura de archivos Excel / CSV con SheetJS
  async function handleFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    if (typeof XLSX === 'undefined') {
      showStatus('No se pudo cargar la librería SheetJS. Verifica tu conexión a internet.', 'error');
      return;
    }

    showStatus(`Procesando ${fileList.length} archivo(s)...`, 'info');
    const allRaw = [];
    const labels = [];

    try {
      for (const file of Array.from(fileList)) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array', cellDates: false });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const json = XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });
        for (const r of json) allRaw.push(r);
        labels.push(`${file.name} (${json.length})`);
      }

      if (allRaw.length === 0) {
        showStatus('El archivo no contiene filas de llamadas legibles.', 'warn');
        return;
      }

      processRows(allRaw, labels);
      showStatus(`✅ Auditoría completada: ${state.allRecords.length.toLocaleString('es-PE')} llamadas evaluadas desde ${fileList.length} archivo(s).`, 'ok');
    } catch (err) {
      console.error(err);
      showStatus(`Error al leer el archivo: ${err.message}`, 'error');
    }
  }

  // Exportar Excel auditado (2 hojas)
  function exportAuditExcel() {
    if (typeof XLSX === 'undefined' || state.filteredRecords.length === 0) return;
    const wb = XLSX.utils.book_new();

    const detailData = state.filteredRecords.map(r => ({
      '#': r.idx,
      'Usuario': r.usuario,
      'Operador': r.operador,
      'Fecha Inicio': r.fechaStr,
      'Servicio': r.servicio,
      'Origen': r.origen,
      'Tipo Cliente': r.raw.tipoCliente,
      'Nº Abonado': r.abonado,
      'Nº CE': r.ce,
      'Cod. Cliente': r.codCliente,
      'Nombre Cliente': r.nombreCliente,
      'Id. Fiscal': r.idFiscal,
      'Motivo': r.motivo,
      'SubMotivo': r.subMotivo,
      'Acción': r.accion,
      'HECO': r.raw.heco,
      'Nº Incidencia': r.raw.incidencia,
      'Ticket Detectado': r.ticketDisplay,
      'Tiempo (s)': r.tiempoSeconds,
      'Faltas Graves': r.audit.graveCount,
      'Alertas Medias': r.audit.mediaCount,
      'Avisos Leves': r.audit.leveCount,
      'Hallazgos Auditoría': r.audit.summaryText,
      'Nivel': r.audit.nivel,
      '% Eficacia': r.score,
      'Comentario SPU': r.raw.comentario
    }));

    const wsDetail = XLSX.utils.json_to_sheet(detailData);
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Llamadas Auditadas');

    const opMap = new Map();
    for (const r of state.filteredRecords) {
      if (!opMap.has(r.operador)) opMap.set(r.operador, { Operador: r.operador, Usuario: r.usuario, Llamadas: 0, _sum: 0, Excelentes: 0, Criticas: 0, FaltasGraves: 0 });
      const o = opMap.get(r.operador);
      o.Llamadas++;
      o._sum += r.score;
      if (r.audit.nivelKey === 'excelente') o.Excelentes++;
      if (r.audit.nivelKey === 'critico') o.Criticas++;
      o.FaltasGraves += r.audit.graveCount;
    }
    const opRows = Array.from(opMap.values())
      .map(o => ({
        Operador: o.Operador,
        Usuario: o.Usuario,
        Llamadas: o.Llamadas,
        'Excelentes (≥85%)': o.Excelentes,
        'Críticas (<50%)': o.Criticas,
        'Faltas Graves': o.FaltasGraves,
        '% Eficacia Promedio': Math.round((o._sum / o.Llamadas) * 10) / 10
      }))
      .sort((a, b) => b['% Eficacia Promedio'] - a['% Eficacia Promedio']);

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(opRows), 'Ranking Operadores');

    const dateTag = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Auditoria_SPU_Movistar_${dateTag}.xlsx`);
    showStatus(`📥 Excel exportado con ${detailData.length} llamadas auditadas y Ranking de Operadores.`, 'ok');
  }

  function switchView(view) {
    state.activeView = view;
    document.querySelectorAll('#view-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $('view-calls').classList.toggle('hidden', view !== 'calls');
    $('view-operators').classList.toggle('hidden', view !== 'operators');
    $('view-analytics').classList.toggle('hidden', view !== 'analytics');
  }

  function clearAllFilters() {
    state.serviceTab = 'ALL';
    state.globalSearch = '';
    state.onlyGraves = false;
    state.activeRuleCode = '';
    for (const k of Object.keys(state.colFilters)) state.colFilters[k] = '';

    $('global-search').value = '';
    $('btn-only-graves').classList.remove('active');
    document.querySelectorAll('.col-filter').forEach(el => { if (el.id !== 'page-size') el.value = ''; });
    document.querySelectorAll('#service-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.service === 'ALL'));
    state.page = 1;
    applyFiltersAndRender();
  }

  function initEvents() {
    $('btn-upload').addEventListener('click', () => $('file-input').click());
    $('file-input').addEventListener('change', e => {
      handleFiles(e.target.files);
      e.target.value = '';
    });

    $('btn-demo').addEventListener('click', () => {
      const demoRows = (window.SPU_SAMPLE_ROWS || []).map(r => ({ ...r, _alreadyMapped: true }));
      processRows(demoRows, [`Demo Movistar Empresas (${demoRows.length} casos)`]);
      showStatus(`⚡ Demo cargado con ${demoRows.length} casos reales representativos. Haz clic en cualquier fila para abrir el Contador CAT + Feedback.`, 'info');
    });

    $('btn-export').addEventListener('click', exportAuditExcel);
    $('btn-close-status').addEventListener('click', hideStatus);

    const dz = $('dropzone');
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => {
      e.preventDefault();
      dz.classList.add('dragover');
    }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => {
      e.preventDefault();
      dz.classList.remove('dragover');
    }));
    dz.addEventListener('drop', e => handleFiles(e.dataTransfer.files));

    $('service-tabs').addEventListener('click', e => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      state.serviceTab = btn.dataset.service;
      document.querySelectorAll('#service-tabs .tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      state.page = 1;
      applyFiltersAndRender();
    });

    $('view-tabs').addEventListener('click', e => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      switchView(btn.dataset.view);
    });

    $('kpi-grid').addEventListener('click', e => {
      const card = e.target.closest('.kpi-card');
      if (!card) return;
      const mode = card.dataset.kpiFilter;
      state.onlyGraves = false;
      $('btn-only-graves').classList.remove('active');
      state.colFilters.scoreRange = '';
      const scoreSel = document.querySelector('.col-filter[data-col="scoreRange"]');
      if (mode === 'graves') {
        state.onlyGraves = true;
        $('btn-only-graves').classList.add('active');
      } else if (['excelente', 'aceptable', 'mejorable', 'critico'].includes(mode)) {
        state.colFilters.scoreRange = mode;
      }
      if (scoreSel) scoreSel.value = state.colFilters.scoreRange;
      switchView('calls');
      state.page = 1;
      applyFiltersAndRender();
    });

    $('global-search').addEventListener('input', e => {
      state.globalSearch = e.target.value;
      state.page = 1;
      applyFiltersAndRender();
    });

    $('btn-only-graves').addEventListener('click', () => {
      state.onlyGraves = !state.onlyGraves;
      $('btn-only-graves').classList.toggle('active', state.onlyGraves);
      state.page = 1;
      applyFiltersAndRender();
    });

    $('btn-clear-filters').addEventListener('click', clearAllFilters);
    $('active-rule-chip').addEventListener('click', () => {
      state.activeRuleCode = '';
      applyFiltersAndRender();
    });

    document.querySelectorAll('#calls-table .col-filter').forEach(el => {
      const col = el.dataset.col;
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        state.colFilters[col] = el.value;
        state.page = 1;
        applyFiltersAndRender();
      });
    });

    document.querySelectorAll('#calls-table thead tr.header-row th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.sortCol === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortCol = key;
          state.sortDir = (key === 'score' || key === 'tiempoSeconds') ? 'desc' : 'asc';
        }
        applyFiltersAndRender();
      });
    });

    document.querySelectorAll('#ops-table thead th[data-opsort]').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.dataset.opsort;
        if (state.opSortCol === key) {
          state.opSortDir = state.opSortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.opSortCol = key;
          state.opSortDir = ['avgScore', 'total', 'excPct', 'critCount', 'gravesCount'].includes(key) ? 'desc' : 'asc';
        }
        renderOperatorsTable();
      });
    });

    // Abrir modal réplica SPU + Feedback al hacer clic en una fila
    $('calls-tbody').addEventListener('click', e => {
      const tr = e.target.closest('tr.data-row');
      if (!tr) return;
      const id = Number(tr.dataset.rowId);
      openSpuModal(id);
    });

    // Controles del modal SPU
    $('btn-close-spu').addEventListener('click', closeSpuModal);
    $('btn-spu-prev').addEventListener('click', () => stepSpuModal(-1));
    $('btn-spu-next').addEventListener('click', () => stepSpuModal(1));
    $('btn-copy-feedback').addEventListener('click', copyCurrentFeedback);
    $('spu-modal').addEventListener('click', e => {
      if (e.target === $('spu-modal')) closeSpuModal();
    });
    document.addEventListener('keydown', e => {
      if (!$('spu-modal').classList.contains('open')) return;
      if (e.key === 'Escape') closeSpuModal();
      else if (e.key === 'ArrowLeft') stepSpuModal(-1);
      else if (e.key === 'ArrowRight') stepSpuModal(1);
    });

    $('ops-tbody').addEventListener('click', e => {
      const btn = e.target.closest('.btn-filter-op');
      if (!btn) return;
      const op = btn.dataset.op;
      state.colFilters.operador = op;
      const sel = document.querySelector('.col-filter[data-col="operador"]');
      if (sel) sel.value = op;
      switchView('calls');
      state.page = 1;
      applyFiltersAndRender();
    });

    $('top-issues-list').addEventListener('click', e => {
      const row = e.target.closest('.bar-row');
      if (!row) return;
      state.activeRuleCode = row.dataset.ruleCode;
      switchView('calls');
      state.page = 1;
      applyFiltersAndRender();
    });
    $('service-breakdown-list').addEventListener('click', e => {
      const row = e.target.closest('.bar-row');
      if (!row) return;
      state.serviceTab = row.dataset.srvJump;
      document.querySelectorAll('#service-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.service === state.serviceTab));
      switchView('calls');
      state.page = 1;
      applyFiltersAndRender();
    });

    $('page-size').addEventListener('change', e => {
      state.pageSize = Number(e.target.value) || 100;
      state.page = 1;
      renderCallsTable();
    });
    $('btn-prev').addEventListener('click', () => {
      if (state.page > 1) { state.page--; renderCallsTable(); }
    });
    $('btn-next').addEventListener('click', () => {
      const totalPages = Math.max(1, Math.ceil(state.filteredRecords.length / state.pageSize));
      if (state.page < totalPages) { state.page++; renderCallsTable(); }
    });

    $('btn-rules').addEventListener('click', () => $('rules-modal').classList.add('open'));
    $('btn-close-rules').addEventListener('click', () => $('rules-modal').classList.remove('open'));
    $('rules-modal').addEventListener('click', e => {
      if (e.target === $('rules-modal')) $('rules-modal').classList.remove('open');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initEvents();
    const demoRows = (window.SPU_SAMPLE_ROWS || []).map(r => ({ ...r, _alreadyMapped: true }));
    processRows(demoRows, [`Demo Movistar Empresas (${demoRows.length} casos)`]);
  });
})();