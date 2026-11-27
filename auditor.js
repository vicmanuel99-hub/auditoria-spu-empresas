/* ============================================================================
 * auditor.js — Motor de Auditoría SPU Movistar Empresas (MFE / MFD / ATEMP / MOV. EMP.)
 * Evalúa cada fila exportada del Contador CAT (SPU) según la operativa oficial.
 * Sin dependencias externas: funciona en navegador y en Node/JScript para pruebas.
 * ============================================================================ */
(function (root) {
  'use strict';

  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function rawStr(s) {
    return String(s == null ? '' : s).trim();
  }

  function digitsOnly(s) {
    return String(s == null ? '' : s).replace(/\D/g, '');
  }

  function parseSeconds(val) {
    if (typeof val === 'number' && !isNaN(val)) return Math.round(val);
    const s = rawStr(val);
    if (!s) return 0;
    if (/^\d+(\.\d+)?$/.test(s)) return Math.round(parseFloat(s));
    const m = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
    if (m) {
      if (m[3] !== undefined) return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]);
      return (+m[1]) * 60 + (+m[2]);
    }
    return 0;
  }

  function isTruthyFlag(v) {
    const s = norm(v);
    return s === '1' || s === 'true' || s === 'si' || s === 'yes' || s === 'x';
  }

  function isValidSpanishIdFiscal(id) {
    const s = rawStr(id).toUpperCase().replace(/[\s-]/g, '');
    if (!s) return false;
    // DNI: 8 digits + letter | NIE: X/Y/Z + 7 digits + letter | CIF: letter + 7 digits + [0-9A-J]
    return /^(\d{8}[A-Z]|[XYZ]\d{7}[A-Z]|[ABCDEFGHJKLMNPQRSUVW]\d{7}[0-9A-J])$/.test(s);
  }

  function isValidFixedES(num) {
    const d = digitsOnly(num);
    return d.length === 9 && (d.startsWith('8') || d.startsWith('9'));
  }

  function isMobileES(num) {
    const d = digitsOnly(num);
    return d.length === 9 && (d.startsWith('6') || d.startsWith('7'));
  }

  // Extrae todos los códigos de tickets presentes en un texto
  function extractTickets(text) {
    const t = rawStr(text);
    const sams = Array.from(new Set(t.match(/\b20\d{12}\b/g) || []));
    const hecos = Array.from(new Set(t.match(/\b2\d[VEZM]\d{6,12}\b/gi) || [])).map(x => x.toUpperCase());
    const recs = Array.from(new Set(t.match(/\bREC[-_\s]?\d{5,10}\b/gi) || [])).map(x => x.toUpperCase().replace(/\s+/g, ''));
    const pets = Array.from(new Set(t.match(/\bPET[-_\s]?\d{5,14}\b/gi) || [])).map(x => x.toUpperCase().replace(/\s+/g, ''));
    const indicos = Array.from(new Set(t.match(/\bGPT[-_\s]?\d{5,12}\b/gi) || [])).map(x => x.toUpperCase().replace(/\s+/g, ''));
    const argonautas = Array.from(new Set(t.match(/\bINC000\d{5,12}\b/gi) || [])).map(x => x.toUpperCase());
    const masivas = Array.from(new Set((t.match(/\b(?:INC[-\s]?\d{5,12}|BTP[-\s]?\d{4,12}|M\d{7,12})\b/gi) || [])
      .filter(x => !/^INC000\d+/i.test(x)))).map(x => x.toUpperCase());
    const cps = Array.from(new Set(t.match(/\bCP\d{7,14}\b/gi) || [])).map(x => x.toUpperCase());
    return { sams, hecos, recs, pets, indicos, argonautas, masivas, cps };
  }

  function hasValidEmailInText(text) {
    const m = rawStr(text).match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    // Excluir el correo técnico interno AdminTEF@mfe.telefonica.net como correo del cliente para encuesta
    const clientEmails = m.filter(e => !/admintef@mfe\.telefonica\.net$/i.test(e));
    return clientEmails.length > 0 ? clientEmails[0] : null;
  }

  function extractAdminTefCode(text) {
    const m = rawStr(text).match(/\b(\d{4,8})admintef@mfe\.telefonica\.net/i);
    return m ? m[1] : null;
  }

  function stripPrefixForLength(comment) {
    // Quita encabezados típicos y etiquetas de plantilla vacía para medir contenido REAL escrito por el agente
    return rawStr(comment)
      .replace(/^(?:ATEMP|MFE|MFD|MOV\.?\s*EMP\.?|MOVILES?)\s*[\|\-:]\s*/i, '')
      .replace(/correo\s*electr[oó]nico\s*para\s*encuesta\s*:\s*aplica\s*\/\s*no\s*aplica\.?/gi, '')
      .replace(/\b(?:datos\s*del\s*cliente|empresa|cif\/nif|cif|nif|n[uú]mero\s*de\s*la\s*l[ií]nea\s*afectada|n[uú]mero\s*de\s*contacto|direcci[oó]n|incidencia|tipo\s*de\s*l[ií]nea|descripci[oó]n\s*del\s*problema|gestiones\s*realizadas|resoluci[oó]n|encuesta|cliente|l[ií]nea\s*afec\.?|telf\.?\s*c|n\.?\s*contacto|n\.?\s*afectado|n\.?\s*cabecera|s[ií]ntoma|cod\.?\s*cliente|ce)\s*:/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasTechnicalActionVerbs(nCom) {
    return /\b(se\s*(?:configura|reconfigura|separa|cambia|modifica|reinicia|resetea|verifica|comprueba|valida|revisa|actualiza|activa|desactiva|abre|genera|crea|transfiere|deriva|envia|realiza|ejecuta|accede|entra|prueba|testea)|entramos|accedemos|separamos|cambiamos|configuramos|reiniciamos|reseteamos|verificamos|comprobamos|portal\s*alejandra|magia|192\.168|banda[s]?\s*(?:2\.4|5)|ssid|canal|wifi\+|reset\s*global|prueba\s*cruzada|cruce\s*de\s*sim|busqueda\s*manual|reprovision|olt|gpon|ont|ping|tracert|nam\s*0|vlr|apn)\b/.test(nCom);
  }

  /**
   * Evalúa una fila normalizada del SPU y devuelve objeto completo de auditoría.
   */
  function auditCall(row) {
    const findings = []; // { severity: 'grave'|'media'|'leve'|'info'|'ok', code, category, points, title, detail }
    const addFinding = (severity, code, category, points, title, detail) => {
      findings.push({ severity, code, category, points, title, detail });
    };

    const usuario = rawStr(row.usuario);
    const operador = rawStr(row.nombre) || usuario || 'Sin operador';
    const servicioRaw = rawStr(row.servicio).toUpperCase();
    const servicio = servicioRaw === 'MFD' ? 'MFD' : servicioRaw;
    const isMFE = servicio === 'MFE' || servicio === 'MFD';
    const isATEMP = servicio === 'ATEMP';
    const isMOV = servicio.includes('MOV');

    const origen = rawStr(row.origen).toUpperCase();
    const isOutbound = origen === 'AGENDADA' || origen === 'BACKOFFICE';
    const tipoCliente = rawStr(row.tipoCliente).toUpperCase();
    const isTelco = tipoCliente === 'TELCO';
    const isLegado = tipoCliente === 'LEGADO';
    const isUnify = isTruthyFlag(row.unify);
    const isBroadSoft = isTruthyFlag(row.broadSoft);

    const abonado = rawStr(row.abonado);
    const llamante = rawStr(row.llamante);
    const contacto = rawStr(row.contacto);
    const ce = rawStr(row.ce);
    const idFiscal = rawStr(row.idFiscal);
    const nombreCliente = rawStr(row.nombreCliente);
    const motivo = rawStr(row.motivo);
    const subMotivo = rawStr(row.subMotivo);
    const tipoCaso = rawStr(row.tipoCaso);
    const accion = rawStr(row.accion);
    const solucion = rawStr(row.solucion);
    const hecoCol = rawStr(row.heco);
    const incidenciaCol = rawStr(row.incidencia);
    const codCliente = rawStr(row.codCliente);
    const comentario = rawStr(row.comentario);
    const tiempo = parseSeconds(row.tiempo);

    const nMotivo = norm(motivo);
    const nSubMotivo = norm(subMotivo);
    const nAccion = norm(accion);
    const nSolucion = norm(solucion);
    const nCom = norm(comentario);
    const nNombreCli = norm(nombreCliente);
    const cleanCom = stripPrefixForLength(comentario);

    // Detecciones de contexto operativo
    const isLlamadaCortada = nAccion.includes('cortada') || nMotivo.includes('cortada');
    const isNoContesta = nAccion.includes('no contesta') || nAccion.includes('ilocalizable');
    const isReagendadoOnly = (nAccion === 'reagendado' || nAccion === 'no contesta' || nAccion === 'ilocalizable') && isOutbound;
    const isComercial =
      nMotivo.includes('comercial') ||
      nAccion.includes('comercial') ||
      nMotivo.includes('postventa') ||
      nSubMotivo.includes('comercial') ||
      nSubMotivo.includes('facturacion') ||
      nSubMotivo.includes('productos - servicios');
    const isNoEsEmpresa = nMotivo.includes('no es empresa') || /\b(1004|1002|residencial|particular|telco)\b/.test(nCom);
    const isNoEsMFE = nMotivo.includes('no es mfe') || isLegado || isTelco;
    const isPuestosMoviles = nMotivo.includes('puestos moviles') || nMotivo === 'moviles' || nMotivo.includes('voz movil') || nMotivo.includes('datos movil') || nMotivo.includes('cobertura movil') || nMotivo.includes('roaming') || nMotivo.includes('smartwatch') || nMotivo.includes('mensajeria');
    const isCobertura = nMotivo.includes('cobertura') || nSubMotivo.includes('cobertura') || /\b(cobertura|egrim|igri)\b/.test(nCom);
    const isPET =
      nAccion.includes('boletin g1') ||
      digitsOnly(abonado) === '900111002' ||
      digitsOnly(idFiscal) === '900111002' ||
      /\b(pet\d{5,}|boletin\s*g1|planta externa|poste[s]?\s*(caido|roto|inclinado)|arqueta|alcantarilla|tapa\s*(rota|hundida|suelta)|cable[s]?\s*(caido|colgando|roto|suelto|bajo)|soterramiento)\b/.test(nCom);
    const isEmergenciaPET = isPET && (
      /\b(112|policia|guardia civil|bomberos|emergencia[s]?|ayuntamiento|sos|proteccion civil|operador[a]?|agente|092|091)\b/.test(nNombreCli + ' ' + nCom) ||
      digitsOnly(abonado) === '900111002'
    );
    const isCEX =
      nMotivo.includes('circuitos especiales') ||
      nMotivo.includes('cex') ||
      nAccion.includes('cex') ||
      /\b(cex\d*|circuito[s]?\s*especial|macroland?|ibercom|datainternet|no procede cex)\b/.test(nCom + ' ' + nNombreCli);
    const isCGC_CGP = /\b(cgc|cgp|centro de gestion|gestor comercial|nos pasa comercial|transferido por comercial|transfiere comercial|derivado de comercial|viene de comercial)\b/.test(nCom);
    const isEscaladoNoFormado =
      (!isMFE && (nMotivo === 'mfe' || nSubMotivo.includes('mfe'))) &&
      (nAccion.includes('agendar') || nAccion.includes('diferir') || nAccion.includes('autodiferir') || nAccion.includes('autoagendar') || nAccion.includes('transferencia'));
    const isHecoAction = nAccion.includes('heco') || Boolean(hecoCol);
    const isReiteracion = nAccion.includes('reiteracion') || /\b(reitera|reiteracion|reclama averia|estado de averia|seguimiento de averia)\b/.test(nCom);
    const isMasivaAction = nAccion.includes('masiva');

    const ticketsCom = extractTickets(comentario);
    const ticketsInc = extractTickets(incidenciaCol);
    const ticketsHeco = extractTickets(hecoCol);
    const allTickets = {
      sams: Array.from(new Set([...ticketsInc.sams, ...ticketsCom.sams])),
      hecos: Array.from(new Set([...ticketsHeco.hecos, ...ticketsInc.hecos, ...ticketsCom.hecos])),
      recs: Array.from(new Set([...ticketsInc.recs, ...ticketsCom.recs])),
      pets: Array.from(new Set([...ticketsInc.pets, ...ticketsCom.pets])),
      indicos: Array.from(new Set([...ticketsInc.indicos, ...ticketsCom.indicos])),
      argonautas: Array.from(new Set([...ticketsInc.argonautas, ...ticketsCom.argonautas])),
      masivas: Array.from(new Set([...ticketsCom.masivas, ...ticketsInc.masivas])),
      cps: Array.from(new Set([...ticketsInc.cps, ...ticketsCom.cps]))
    };

    const hasAnyTicketInCol = Boolean(incidenciaCol || hecoCol);

    // =========================================================================
    // 1. DATOS DEL CLIENTE Y CAMPOS OBLIGATORIOS
    // =========================================================================
    const exemptNombre = (isLlamadaCortada && tiempo < 45) || isNoContesta || isEmergenciaPET;
    const junkNombreRegex = /^(ca|nd|n\/a|na|nn|xx|xxx|s\/n|sn|sin nombre|cliente|operador|usuario|titular|empresa|prueba|test|hola|si|no|\.+|-+|\d+)$/;
    const nombreLooksLikeCifOrPhone = isValidSpanishIdFiscal(nombreCliente) || digitsOnly(nombreCliente).length >= 7;
    const nombreLooksLikeSentence = nombreCliente.length > 35 && /\b(llama|tiene|quiere|indica|averia|linea|router|internet)\b/.test(nNombreCli);

    if (!exemptNombre) {
      if (!nombreCliente) {
        addFinding('media', 'NOMBRE_VACIO', 'Datos Cliente', -10, 'Nombre Cliente vacío', 'No se registró el nombre de la persona que llama.');
      } else if (junkNombreRegex.test(nNombreCli) || nombreCliente.length < 2) {
        addFinding('media', 'NOMBRE_BASURA', 'Datos Cliente', -10, 'Nombre Cliente inválido', `Se colocó "${nombreCliente}" en lugar del nombre real del contacto.`);
      } else if (nombreLooksLikeCifOrPhone || nombreLooksLikeSentence) {
        addFinding('media', 'NOMBRE_INCORRECTO', 'Datos Cliente', -9, 'Dato erróneo en Nombre Cliente', `Se pegó un CIF, teléfono o frase en Nombre Cliente ("${nombreCliente.slice(0, 30)}").`);
      }
    }

    // Id. Fiscal (CIF/NIF) — exento en PET/900111002, cortada/no contesta, No es empresa
    const exemptIdFiscal = isPET || isEmergenciaPET || (isLlamadaCortada && tiempo < 45) || isNoContesta || isNoEsEmpresa;
    if (!exemptIdFiscal) {
      if (!idFiscal) {
        addFinding('leve', 'CIF_VACIO', 'Datos Cliente', -6, 'Id. Fiscal vacío', 'Falta registrar el CIF/NIF del cliente.');
      } else if (!isValidSpanishIdFiscal(idFiscal) && !/^X0{7,8}$/i.test(idFiscal)) {
        addFinding('leve', 'CIF_FORMATO', 'Datos Cliente', -5, 'Formato de Id. Fiscal atípico', `El Id. Fiscal "${idFiscal}" no tiene formato estándar de CIF/NIF/NIE.`);
      }
    }

    // Reglas específicas MFE / MFD BroadSoft: Nº CE y Cod. Cliente
    const requiresMfeIds =
      isMFE &&
      !isNoEsMFE &&
      !isUnify &&
      !isPuestosMoviles &&
      !isComercial &&
      !isNoEsEmpresa &&
      !isPET &&
      !isCEX &&
      !(isLlamadaCortada && tiempo < 45) &&
      !isNoContesta;

    if (requiresMfeIds) {
      // Validación Nº CE
      const ceDig = digitsOnly(ce);
      const conDig = digitsOnly(contacto);
      const llaDig = digitsOnly(llamante);
      if (!ce) {
        addFinding('media', 'CE_VACIO', 'Datos MFE', -10, 'Falta Nº CE (MFE)', 'En llamadas MFE/MFD BroadSoft debe registrarse el Nº CE (cabecera fija).');
      } else if (isMobileES(ce)) {
        const isPlusMinusOne =
          (conDig.length === 9 && Math.abs(parseInt(ceDig, 10) - parseInt(conDig, 10)) <= 2) ||
          (llaDig.length === 9 && Math.abs(parseInt(ceDig, 10) - parseInt(llaDig, 10)) <= 2);
        addFinding(
          'grave',
          'CE_MOVIL_TRUCO',
          'Datos MFE',
          isPlusMinusOne ? -18 : -14,
          isPlusMinusOne ? 'Nº CE alterado con móvil de contacto' : 'Nº CE inválido (número móvil)',
          `Se registró un móvil (${ce}) en Nº CE; debe ser una cabecera fija española (8xx/9xx) distinta al Nº Contacto.`
        );
      } else if (!isValidFixedES(ce)) {
        addFinding('media', 'CE_FORMATO', 'Datos MFE', -9, 'Nº CE con formato inválido', `El valor "${ce}" no corresponde a un número fijo español de 9 dígitos.`);
      } else if (conDig && ceDig === conDig) {
        addFinding('leve', 'CE_IGUAL_CONTACTO', 'Datos MFE', -6, 'Nº CE idéntico a Nº Contacto', `Nº CE (${ce}) coincide exactamente con Nº Contacto.`);
      }

      // Validación Cod. Cliente
      const codDig = digitsOnly(codCliente);
      const adminTefCode = extractAdminTefCode(comentario);
      const phonesToCompare = [digitsOnly(abonado), ceDig, conDig, llaDig].filter(p => p.length >= 9);
      const isTruncatedPhone = codDig.length >= 5 && phonesToCompare.some(p => p.startsWith(codDig) && codDig.length < p.length);
      const isTruncatedSam = codDig.length >= 5 && allTickets.sams.some(s => s.startsWith(codDig));
      const isFakeRepeated = codDig.length > 0 && (/^(\d)\1+$/.test(codDig) || codDig === '12345' || codDig === '123456' || codDig === '1234567');

      if (!codCliente) {
        if (adminTefCode && !/^0+$/.test(adminTefCode)) {
          addFinding('leve', 'COD_CLI_SOLO_TEXTO', 'Datos MFE', -6, 'Cod. Cliente solo en comentario', `Faltó copiar el Cod. Cliente (${adminTefCode}) en la columna Cod. Cliente.`);
        } else {
          addFinding('media', 'COD_CLI_VACIO', 'Datos MFE', -10, 'Falta Cod. Cliente (MFE)', 'En clientes MFE/MFD BroadSoft debe rellenarse el Cod. Cliente real.');
        }
      } else if (isFakeRepeated) {
        addFinding('media', 'COD_CLI_FALSO', 'Datos MFE', -14, 'Cod. Cliente de relleno', `Se ingresó un código falso ("${codCliente}") en lugar de buscar el Cod. Cliente real.`);
      } else if (isTruncatedPhone) {
        addFinding('media', 'COD_CLI_TRUNCADO_TEL', 'Datos MFE', -14, 'Cod. Cliente trucado (teléfono truncado)', `Se colocaron los primeros dígitos de un teléfono ("${codCliente}") en lugar del Cod. Cliente real.`);
      } else if (isTruncatedSam) {
        addFinding('media', 'COD_CLI_TRUNCADO_SAM', 'Datos MFE', -12, 'Cod. Cliente trucado (SAM truncado)', `Se pegaron los primeros dígitos del SAM ("${codCliente}") en Cod. Cliente.`);
      } else if (codDig.length < 4 || codDig.length > 8) {
        addFinding('leve', 'COD_CLI_LONGITUD', 'Datos MFE', -6, 'Longitud atípica en Cod. Cliente', `Cod. Cliente "${codCliente}" no tiene la longitud habitual (5–6 dígitos).`);
      }
    }

    // =========================================================================
    // 2. 🚨 FALTA GRAVE: PROTOCOLO DE SEGURIDAD (ACTIVAR DESVÍO O PUK)
    // =========================================================================
    const mentionsDesvio = /\b(desvio[s]?|desviar|desviada|desviado|llamadas desviadas|redireccion)\b/.test(nCom) ||
      /\b(activar|active|activacion\s*de|poner|aplicar|solicita)\s+(?:un\s+|el\s+)?di\b/.test(nCom) ||
      nMotivo.includes('desvio') || nSubMotivo.includes('desvio');
    const isDeactivatingDesvio = /\b(quitar|quitemos|desactivar|desactivamos|eliminar|anular|retirar|borrar|cancelar|sacar)\s+(?:el\s+|los\s+|un\s+|la\s+)?(?:desvio|di\b)/.test(nCom) ||
      /\bdesvio[s]?\s+(?:quitado|desactivado|eliminado|anulado|retirado)/.test(nCom);
    const isFollowupDesvio = /\b(llamada\s*de\s*seguimiento|funciona\s*correctamente\s*el\s*desvio|comprobar\s*(?:si\s*)?funciona\s*el\s*desvio|reconfiguracion\s*pendiente)\b/.test(nCom);
    const isActivatingDesvio =
      mentionsDesvio &&
      !isDeactivatingDesvio &&
      !isFollowupDesvio &&
      !isEscaladoNoFormado &&
      !isNoContesta &&
      !isLlamadaCortada &&
      (
        /\b(activar|active|activacion\s*de|poner|configurar|realizar|hacer|solicita|pide|desea\s*(?:que\s*se\s*le\s*)?(?:activar|active|realizar)|establecer|aplicar|gestionar|se\s*activa|se\s*realiza|se\s*configura|se\s*aplica|se\s*pone)\s+(?:un\s+|el\s+|los\s+)?(?:desvio|di\b)/.test(nCom) ||
        /\bdesvio\s+(?:activado|aplicado|realizado|configurado|incondicional|a\s+movil|al\s+\d|hacia|por\s+ocupado|si\s+no\s+contesta|en\s+centralita)/.test(nCom) ||
        (nMotivo.includes('desvio') && (nAccion.includes('resuelto') || nAccion.includes('heco') || nAccion.includes('registro')))
      );

    const isPUK = /\b(puk|codigo\s*puk|numero\s*puk)\b/.test(nCom + ' ' + nSubMotivo) && !isNoContesta && !isLlamadaCortada;

    if (isActivatingDesvio || isPUK) {
      const gestionTipo = isPUK ? 'gestión de PUK' : 'activación de desvío';
      if (isCGC_CGP) {
        addFinding('ok', 'SEGURIDAD_EXENTO_COMERCIAL', 'Seguridad', 0, `Protocolo exento por transferencia Comercial/CGC (${gestionTipo})`, 'Se documenta que proviene validado desde Comercial/CGC.');
      } else {
        // Condiciones 2 de 3:
        const condInterlocutor = /\b(es\s*interlocutor|interlocutor\s*(?:autorizado|validado|verificado|ok)|autorizado\s*en\s*(?:ficha|sistema|spu|cuenta)|persona\s*autorizada|contacto\s*autorizado|titular\s*validado)\b/.test(nCom);
        const condCuenta = /\b(4\s*(?:ultimos|digitos)|ultimos\s*4|cuatro\s*(?:ultimos|digitos)|cuenta\s*bancaria|iban|digitos\s*de\s*(?:la\s*)?cuenta|num(?:ero)?\s*de\s*cuenta|cc\s*ok|banco\s*ok)\b/.test(nCom);
        const condLineaEmpresa =
          /\b(llama\s*(?:desde|de)\s*(?:linea|numero|telefono|movil|fijo)\s*(?:de\s*la\s*)?empresa|linea\s*(?:llamante\s*\d*\s*)?(?:de\s*(?:la\s*)?empresa|pertenece\s*a\s*(?:la\s*)?empresa)|numero\s*de\s*(?:la\s*)?empresa|pertenece\s*a\s*(?:la\s*)?empresa|llamante\s*de\s*empresa)\b/.test(nCom) ||
          (digitsOnly(llamante).length === 9 && (digitsOnly(llamante) === digitsOnly(abonado) || digitsOnly(llamante) === digitsOnly(ce)));
        const explicitProtocol = /\b(pasa\s*(?:el\s*|los\s*)?protocolo[s]?(?:\s*de\s*seguridad)?|protocolo[s]?\s*(?:de\s*seguridad\s*)?(?:ok|correcto|superado|validado|pasado|cumplido)|pasa\s*(?:las\s*)?[23]\s*(?:preguntas|condiciones|validaciones)|seguridad\s*(?:ok|validada|superada))\b/.test(nCom);
        const failedProtocol = /\b(no\s*pasa\s*(?:el\s*|los\s*)?protocolo[s]?|no\s*supera\s*protocolo|no\s*autorizado|no\s*es\s*interlocutor|no\s*sabe\s*(?:los\s*)?4\s*digitos|sin\s*protocolo|no\s*se\s*puede\s*activar)\b/.test(nCom);

        const metCount = (condInterlocutor ? 1 : 0) + (condCuenta ? 1 : 0) + (condLineaEmpresa ? 1 : 0);

        if (failedProtocol) {
          addFinding('ok', 'SEGURIDAD_DENEGADA_OK', 'Seguridad', 0, `Protocolo de seguridad aplicado (${gestionTipo})`, 'El cliente no superó seguridad y se documentó correctamente.');
        } else if (metCount >= 2 || explicitProtocol) {
          addFinding('ok', 'SEGURIDAD_OK', 'Seguridad', 0, `Protocolo de seguridad validado (${gestionTipo})`, metCount >= 2 ? `Cumple ${metCount}/3 condiciones de validación.` : 'Se documenta validación de protocolo de seguridad.');
        } else if (metCount === 1) {
          addFinding('grave', 'SEGURIDAD_INCOMPLETA', 'Seguridad', -22, `Protocolo de seguridad incompleto (${gestionTipo})`, 'Solo se evidencia 1 de las 3 condiciones (se requieren mínimo 2: interlocutor autorizado, 4 últimos dígitos de cuenta bancaria o llamada desde línea de la empresa).');
        } else {
          addFinding('grave', 'SEGURIDAD_FALTANTE', 'Seguridad', -30, `🚨 Sin protocolo de seguridad en ${gestionTipo}`, `Falta grave: en ${gestionTipo} es obligatorio validar mínimo 2 de 3 condiciones (interlocutor autorizado, últimos 4 dígitos cuenta bancaria o llamar desde línea de empresa) y documentarlo.`);
        }
      }
    }

    // =========================================================================
    // 3. 🚨 TICKETS, COLUMNAS OBLIGATORIAS Y ANTI-EVASIÓN SPU
    // =========================================================================
    const mentionsOpeningFault =
      /\b(se\s*(?:abre|genera|crea|tramita|registra|deja\s*abierta|levanta|cursa)|hemos\s*(?:abierto|generado|creado)|abro|abrimos|genero|generamos|el\s*numero\s*de\s*(?:averia|incidencia|boletin|ticket|sam|pet|rec)\s*es|boletin\s*(?:abierto|generado|creado)|averia\s*(?:abierta|generada|creada)|se\s*ha\s*(?:generado|abierto|creado)\s*(?:su\s*|la\s*|un\s*)?(?:boletin|averia|incidencia|sam|heco|pet|rec|egrim))\b/.test(nCom);
    const mentionsOpeningHeco =
      /\b(se\s*(?:abre|genera|crea|registra|cursa|envia)|boletin\s*heco|heco\s*(?:abierto|generado|creado|registrado|pendiente)|se\s*ha\s*generado\s*su\s*boletin\s*heco)\b/.test(nCom) ||
      ticketsCom.hecos.length > 0;
    const mentionsOpeningPet =
      isPET && (mentionsOpeningFault || ticketsCom.pets.length > 0 || nAccion.includes('boletin g1'));
    const citingOldRecOnly = /\b(por\s*la\s*rec|con\s*la\s*rec|de\s*la\s*rec|ya\s*tiene\s*(?:una\s*)?rec|tenia\s*(?:una\s*)?rec|anterior\s*rec)\b/.test(nCom) && !mentionsOpeningFault;
    const mentionsOpeningRec =
      nAccion.includes('egrim') ||
      /\b(se\s*(?:abre|genera|crea)\s*(?:un\s*|una\s*)?(?:rec|egrim))\b/.test(nCom) ||
      (ticketsCom.recs.length > 0 && !citingOldRecOnly);
    const mentionsOpeningIndico =
      ticketsCom.indicos.length > 0 || nAccion.includes('indico');

    const isEvasiveAction =
      nAccion === 'resuelto' ||
      nAccion === 'asesoramiento' ||
      nAccion === 'asesoramiento averia' ||
      nAccion === 'autoagendar' ||
      nAccion === 'agendar' ||
      nAccion === 'autodiferir';

    // 3a. SAM abierto en texto pero omitido en Nº Incidencia (excepto Reiteración Avería!)
    const samOpenedButNoCol =
      !isReiteracion &&
      !isMasivaAction &&
      !incidenciaCol &&
      (
        (ticketsCom.sams.length > 0 && (mentionsOpeningFault || nAccion.includes('abierto averia') || isEvasiveAction)) ||
        (mentionsOpeningFault && !mentionsOpeningHeco && !mentionsOpeningPet && !mentionsOpeningRec && !mentionsOpeningIndico && /\b(sam|averia)\b/.test(nCom))
      );

    if (samOpenedButNoCol) {
      if (isEvasiveAction && ticketsCom.sams.length > 0) {
        addFinding('grave', 'EVASION_SAM_ACCION', 'Tickets / SPU', -30, '🚨 Evasión de campo SAM en SPU', `Abrió SAM (${ticketsCom.sams[0]}) en el comentario pero tipificó como "${accion}" dejando Nº Incidencia vacío.`);
      } else if (ticketsCom.sams.length > 0) {
        addFinding('grave', 'SAM_SIN_COLUMNA', 'Tickets / SPU', -24, 'SAM omitido en columna Nº Incidencia', `Se documenta apertura de SAM (${ticketsCom.sams[0]}) en texto pero Nº Incidencia está vacío.`);
      } else if (isEvasiveAction) {
        addFinding('grave', 'EVASION_AVERIA_SIN_CODIGO', 'Tickets / SPU', -28, '🚨 Apertura de avería sin código ni campo Nº Incidencia', `El comentario indica apertura de avería, pero se tipificó "${accion}" sin código en Nº Incidencia ni texto.`);
      } else {
        addFinding('grave', 'AVERIA_SIN_CODIGO', 'Tickets / SPU', -22, 'Avería abierta sin Nº Incidencia', 'Se indica apertura de avería pero no figura el código en Nº Incidencia.');
      }
    }

    // 3b. Acción = Abierto Avería pero Nº Incidencia vacío
    if (nAccion.includes('abierto averia') && !incidenciaCol && !samOpenedButNoCol) {
      addFinding('grave', 'ACCION_AVERIA_SIN_INC', 'Tickets / SPU', -24, 'Acción "Abierto Avería" sin Nº Incidencia', 'Se tipificó Abierto Avería pero la columna Nº Incidencia quedó vacía.');
    }

    // 3c. HECO en texto pero columna HECO vacía (o puesto en Nº Incidencia)
    if (mentionsOpeningHeco && !hecoCol && !isReiteracion) {
      if (ticketsInc.hecos.length > 0) {
        addFinding('media', 'HECO_EN_COL_ERRONEA', 'Tickets / SPU', -10, 'HECO colocado en Nº Incidencia', `El código HECO (${ticketsInc.hecos[0]}) se puso en Nº Incidencia en lugar de la columna HECO.`);
      } else if (ticketsCom.hecos.length > 0) {
        addFinding('grave', 'HECO_SIN_COLUMNA', 'Tickets / SPU', -22, 'Código HECO omitido en columna HECO', `Se registró HECO (${ticketsCom.hecos[0]}) en el comentario pero la columna HECO está vacía${isEvasiveAction ? ` (Acción: "${accion}")` : ''}.`);
      } else if (/\bboletin\s*heco\b/.test(nCom) && !nAccion.includes('heco') && !nAccion.includes('agendar') && !nAccion.includes('diferir')) {
        addFinding('media', 'HECO_NO_TIPICADO', 'Tickets / SPU', -14, 'Gestión HECO mal tipificada', 'Se gestionó un boletín HECO sin tipificar acción HECO ni informar código en columna HECO.');
      }
    }

    // 3d. REC / EGRIM en texto pero Nº Incidencia vacío (excepto reiteración)
    if (mentionsOpeningRec && !incidenciaCol && !isReiteracion) {
      addFinding('grave', 'REC_SIN_COLUMNA', 'Tickets / SPU', isEvasiveAction ? -28 : -22, 'Código REC/EGRIM omitido en Nº Incidencia', `Se documenta REC/EGRIM (${ticketsCom.recs[0] || 'sin código'}) pero Nº Incidencia está vacío${isEvasiveAction ? ` y Acción = "${accion}"` : ''}.`);
    }

    // 3e. PET (Boletín G1) — usuario confirmó: código PET obligatorio en Nº Incidencia!
    if (mentionsOpeningPet && !isReiteracion) {
      if (!incidenciaCol) {
        addFinding('grave', 'PET_SIN_COLUMNA', 'Tickets / SPU', -24, 'Código PET omitido en Nº Incidencia', `En boletines PET (Planta Externa) es obligatorio registrar el código PET... en Nº Incidencia${ticketsCom.pets[0] ? ` (detectado ${ticketsCom.pets[0]} en comentario)` : ''}.`);
      } else if (!/^PET/i.test(incidenciaCol) && ticketsCom.pets.length > 0) {
        addFinding('media', 'PET_COL_FORMATO', 'Tickets / SPU', -10, 'Nº Incidencia no coincide con código PET', `Se registró "${incidenciaCol}" en Nº Incidencia pero el código PET es ${ticketsCom.pets[0]}.`);
      }
    }

    // 3f. INDICO (GPT-...)
    if (mentionsOpeningIndico && !incidenciaCol && !isReiteracion) {
      addFinding('media', 'INDICO_SIN_COLUMNA', 'Tickets / SPU', -16, 'Código INDICO (GPT) omitido en Nº Incidencia', `Se menciona INDICO (${ticketsCom.indicos[0] || 'GPT'}) pero Nº Incidencia quedó vacío.`);
    }

    // 3g. Reiteración Avería — NO penalizar Nº Incidencia vacía, solo comprobar que cite código en texto
    if (isReiteracion) {
      const hasAnyRef = allTickets.sams.length > 0 || allTickets.recs.length > 0 || allTickets.pets.length > 0 || allTickets.hecos.length > 0 || allTickets.indicos.length > 0 || allTickets.masivas.length > 0 || allTickets.argonautas.length > 0 || allTickets.cps.length > 0;
      if (!hasAnyRef) {
        addFinding('leve', 'REITERACION_SIN_REF', 'Tickets / SPU', -8, 'Reiteración sin código de avería citado', 'En reiteraciones no hace falta rellenar Nº Incidencia, pero sí citar el código de la avería reiterada en el comentario.');
      } else {
        addFinding('ok', 'REITERACION_OK', 'Tickets / SPU', 0, 'Reiteración documentada con código', 'Se referencia el ticket existente correctamente (Nº Incidencia opcional en reiteración).');
      }
    }

    // 3h. Datos de contacto obligatorios (PC / TC / HC) al abrir SAM, HECO o REC
    const openedActionableTicket =
      !isReiteracion && (
        allTickets.sams.length > 0 ||
        allTickets.hecos.length > 0 ||
        allTickets.recs.length > 0 ||
        nAccion.includes('abierto averia') ||
        nAccion.includes('registro heco') ||
        nAccion.includes('egrim')
      );

    if (openedActionableTicket && !isPET) {
      const hasPC = /\b(pc\b|p\.c\.|persona\s*de\s*contacto|contacto\s*:|preguntar\s*por|sr\.|sra\.|contacto\s+[a-z]{3,})\b/.test(nCom);
      const hasTC = /\b(tc\b|t\.c\.|nc\b|n\.?\s*contacto|nro\.?\s*contacto|telf\.?\s*c|tlf|telf|tel\.|telefono\s*de\s*contacto|movil\s*de\s*contacto|llamar\s*al)\b/.test(nCom) || /\b[6789]\d{8}\b/.test(comentario);
      const hasHC = /\b(hc\b|h\.c\.|horario|disponib|de\s*\d{1,2}\s*(?:h|:00)?\s*a\s*\d{1,2}|ma[nñ]ana[s]?|tarde[s]?|24\s*h|24\/7|comercial|todo\s*el\s*dia|oficina|l-v|lunes\s*a)\b/.test(nCom);
      const missingContactParts = [];
      if (!hasPC && !nombreCliente) missingContactParts.push('PC (persona)');
      else if (!hasPC) missingContactParts.push('PC');
      if (!hasTC) missingContactParts.push('TC (teléfono)');
      if (!hasHC) missingContactParts.push('HC (horario)');

      if (missingContactParts.length === 3) {
        addFinding('media', 'CONTACTO_TICKET_VACIO', 'Datos Contacto', -14, 'Faltan PC / TC / HC para técnico/España', 'Al abrir SAM, HECO o REC es obligatorio indicar persona, teléfono y horario de contacto en el comentario.');
      } else if (missingContactParts.length >= 1) {
        addFinding('leve', 'CONTACTO_TICKET_PARCIAL', 'Datos Contacto', missingContactParts.length === 2 ? -9 : -5, `Contacto incompleto en ticket (${missingContactParts.join(', ')})`, `Falta especificar ${missingContactParts.join(' y ')} en el comentario para la gestión técnica.`);
      }
    }

    // =========================================================================
    // 4. CORREO ELECTRÓNICO PARA ENCUESTA (CON LAS 10 EXENCIONES OFICIALES)
    // =========================================================================
    const emailExemptReasons = [];
    if (isComercial) emailExemptReasons.push('Comercial');
    if (isCobertura) emailExemptReasons.push('Cobertura móvil');
    if (isOutbound || /\b(llamada\s*saliente|se\s*llama\s*al\s*cliente|seguimiento\s*saliente)\b/.test(nCom)) emailExemptReasons.push(`Saliente (${origen || 'seguimiento'})`);
    if (isCGC_CGP) emailExemptReasons.push('CGC / CGP');
    if (isHecoAction || allTickets.hecos.length > 0) emailExemptReasons.push('Ticket HECO');
    if (isPET) emailExemptReasons.push('PET (Planta Externa)');
    if (isCEX) emailExemptReasons.push('CEX (Circuito Especial)');
    if (isTelco || isNoEsEmpresa) emailExemptReasons.push('TELCO / Residencial');
    if (isEscaladoNoFormado) emailExemptReasons.push('Operador no formado en nivel superior');
    if (isLlamadaCortada || isNoContesta) emailExemptReasons.push('Cortada / No contesta');

    // Validación especial CEX (usuario confirmó: "No procede CEX" es correcto si es CEX, pero debe indicar tipo de CEX)
    const saysNoProcedeCex = /\bno\s*procede\s*cex\b/.test(nCom);
    const hasCexType = /\b(cex\s*(?:estandar|standard|premium|basico|oro|plata|vip|plus|avanzado|gestionado|empresa)|cex\s*\d{2}\w*|macroland?|ibercom|datainternet|sd-?wan|vpn\s*ip|linea\s*dedicada|circuito\s*dedicado)\b/.test(nCom + ' ' + nNombreCli);
    if (isCEX && saysNoProcedeCex && !hasCexType) {
      addFinding('leve', 'CEX_SIN_TIPO', 'Correo / CEX', -5, 'CEX sin especificar tipo', 'Indica "No procede CEX" (exento de correo), pero debe especificar qué tipo de CEX es (ej. CEX21, Estándar, Premium, MacroLAN, etc.).');
    }

    if (emailExemptReasons.length === 0) {
      const clientEmail = hasValidEmailInText(comentario);
      const clientRefusedEmail = /\b(no\s*(?:brinda|facilita|da|proporciona|quiere\s*dar|desea\s*dar|sabe|tiene|recuerda|dispone)\s*(?:de\s*)?(?:su\s*)?(?:correo|email|mail)|sin\s*(?:correo|email|mail)|cliente\s*(?:rechaza|niega)\s*(?:correo|encuesta)|no\s*desea\s*encuesta)\b/.test(nCom);
      const unfilledEmailTemplate = /correo\s*electronico\s*para\s*encuesta\s*:\s*(?:aplica\s*\/\s*no\s*aplica|\.\s*$|$)/i.test(nCom);
      const phoneAsEmail = /(?:correo|email|mail)\s*[:=-]?\s*[6789]\d{8}\b/i.test(nCom);

      if (phoneAsEmail && !clientEmail) {
        addFinding('media', 'CORREO_ES_TELEFONO', 'Correo Encuesta', -12, 'Teléfono colocado en lugar de correo', 'Se registró un número de teléfono en el campo de correo del comentario.');
      } else if (unfilledEmailTemplate && !clientEmail && !clientRefusedEmail) {
        addFinding('media', 'CORREO_PLANTILLA_VACIA', 'Correo Encuesta', -12, 'Plantilla de correo sin completar', 'Se dejó "Correo electrónico para encuesta: Aplica / No aplica." sin rellenar el correo.');
      } else if (!clientEmail && !clientRefusedEmail) {
        addFinding('media', 'CORREO_FALTANTE', 'Correo Encuesta', -12, 'Falta correo electrónico', `Obligatorio pedir y registrar correo en llamadas entrantes ${servicio} (no aplica exención).`);
      } else {
        addFinding('ok', 'CORREO_OK', 'Correo Encuesta', 0, clientEmail ? 'Correo registrado' : 'Negativa de correo documentada', clientEmail ? `Correo detectado: ${clientEmail}` : 'Se documentó que el cliente no brinda/no tiene correo.');
      }
    } else {
      addFinding('info', 'CORREO_EXENTO', 'Correo Encuesta', 0, `Correo exento (${emailExemptReasons[0]})`, `Exención válida por: ${emailExemptReasons.join(', ')}.`);
    }

    // =========================================================================
    // 5. CALIDAD TÉCNICA, DESCARTES, GESTIÓN REAL Y PRUEBAS POR SERVICIO
    // =========================================================================
    // 5a. Comentario vacío, pobrísimo o gestión hueca ("se soluciono" sin pruebas / caso sin cierre)
    const isVeryShortNonExempt = !isNoContesta && !(isLlamadaCortada && tiempo < 35) && !isReagendadoOnly;
    if (isVeryShortNonExempt) {
      if (cleanCom.length < 15) {
        addFinding('grave', 'COMENTARIO_VACIO', 'Documentación', -30, '🚨 Comentario prácticamente vacío', `Solo contiene "${cleanCom || '(vacío)'}". Falta motivo detallado, descartes y gestión realizada.`);
      } else if (cleanCom.length < 40) {
        addFinding('media', 'COMENTARIO_POBRE', 'Documentación', -16, 'Comentario muy escueto', `Solo ${cleanCom.length} caracteres útiles (sin etiquetas de plantilla); insuficiente para respaldar la gestión.`);
      }
    }

    // 5a-bis. Detección de gestión hueca en plantilla (ej. "Gestiones realizadas: se soluciono / Resolución: se soluciono" sin pruebas ni pasos)
    const gestMatch = nCom.match(/gestiones\s*realizadas\s*:\s*([^\n.;|]{0,80})/);
    const resMatch = nCom.match(/resolucion\s*:\s*([^\n.;|]{0,80})/);
    const hollowPhrase = /^(?:se\s*(?:soluciono|soluciona|resolvio|resuelve|arregla|arreglo)|solucionado|resuelto|ok|listo|todo\s*ok|funciona|ya\s*funciona|cerrado|ninguna|n\/a|\s)*$/;
    const hasHollowTemplateGestion =
      (gestMatch && hollowPhrase.test(gestMatch[1].trim())) ||
      (resMatch && hollowPhrase.test(resMatch[1].trim()) && !hasTechnicalActionVerbs(nCom));

    if (isVeryShortNonExempt && !isComercial && !isNoEsEmpresa && !isEscaladoNoFormado && hasHollowTemplateGestion && !hasTechnicalActionVerbs(nCom)) {
      addFinding(
        'grave',
        'GESTION_HUECA_SIN_PRUEBAS',
        'Calidad de Gestión',
        -22,
        '🚨 Gestión/resolución hueca sin pruebas',
        'Solo indica "se solucionó / resuelto" sin detallar qué pruebas, diagnósticos o pasos técnicos se hicieron para resolverlo ni si el cliente validó el funcionamiento.'
      );
    }

    // 5a-ter. Bajada / reducción de velocidad en CUALQUIER servicio (ATEMP, MOV. EMP., MFE) sin derivación/gestión real hacia Comercial
    const mentionsSpeedReduction =
      /\b(fecha\s*bajada\s*(?:de\s*)?velocidad|bajada\s*(?:de\s*)?velocidad|reduccion\s*(?:de\s*)?velocidad|bono\s*(?:de\s*datos\s*)?(?:agotado|consumido)|gigas\s*(?:agotados|consumidos)|limite\s*de\s*datos\s*alcanzado)\b/.test(nCom) &&
      !/\b(no\s*(?:tiene\s*|presenta\s*)?(?:reduccion|bajada)\s*(?:de\s*)?velocidad|sin\s*(?:reduccion|bajada)\s*(?:de\s*)?velocidad)\b/.test(nCom);

    if (mentionsSpeedReduction && !isNoContesta && !isLlamadaCortada) {
      const handledComercial =
        nAccion.includes('transferencia') ||
        nAccion.includes('comercial') ||
        /\b(se\s*(?:transfiere|deriva|pasa)\s*(?:a\s*)?comercial|transferencia\s*(?:a\s*)?comercial|area\s*comercial|departamento\s*comercial|canal\s*comercial|llamar\s*al\s*(?:1489|900|1004)|activar\s*(?:un\s*)?bono|contratar\s*(?:un\s*)?bono|ampliar\s*(?:tarifa|datos|bono)|cliente\s*(?:conforme|acept|entend|no\s*desea\s*(?:transferencia|bono|ampliar)))\b/.test(nCom);
      if (!handledComercial) {
        addFinding(
          'media',
          'GESTION_INCOMPLETA_BAJADA_VELOCIDAD',
          'Calidad de Gestión',
          -18,
          'Bajada de velocidad sin derivación ni cierre',
          'Solo informa el motivo de la bajada de velocidad, pero no documenta transferencia a Comercial, orientación para ampliar bono ni conformidad del cliente.'
        );
      }
    }

    // 5a-quater. Caso dejado "en el aire" (solo explica un síntoma/motivo con "se le indica" sin acción resolutiva, derivación ni conformidad)
    const passiveOnlyClosure =
      isVeryShortNonExempt &&
      !mentionsSpeedReduction &&
      !openedActionableTicket &&
      !isReiteracion &&
      !isMasivaAction &&
      !isComercial &&
      !isNoEsEmpresa &&
      !isPET &&
      !isCEX &&
      !isEscaladoNoFormado &&
      /\b(se\s*le\s*indica\s*(?:que\s*ese\s*es\s*el\s*motivo|el\s*motivo|que\s*pruebe\s*mas\s*tarde|que\s*espere))\b/.test(nCom) &&
      !/\b(conforme|resuelto|funciona|navega|transfiere|deriva|comercial|agenda|sam|heco|rec-|pet|masiva|inc-)\b/.test(nCom);
    if (passiveOnlyClosure) {
      addFinding(
        'media',
        'GESTION_SIN_CIERRE',
        'Calidad de Gestión',
        -14,
        'Gestión incompleta sin solución ni cierre',
        'Se limita a indicar el motivo o pedir esperar sin documentar solución, derivación o conformidad del cliente.'
      );
    }

    // Aviso leve si dejó "Correo electrónico para encuesta: Aplica / No aplica." sin limpiar aunque puso correo en otra línea
    if (emailExemptReasons.length === 0 && hasValidEmailInText(comentario) && /correo\s*electronico\s*para\s*encuesta\s*:\s*aplica\s*\/\s*no\s*aplica/i.test(nCom)) {
      addFinding('leve', 'PLANTILLA_SIN_LIMPIAR', 'Documentación', -3, 'Plantilla de correo dejada sin depurar', 'Se registró el correo arriba pero quedó el texto "Aplica / No aplica." sin editar.');
    }

    // 5b. Conectividad Fija (MFE / MFD / ATEMP o avería fija en otro skill)
    const isFixedConnectivity =
      !isComercial && !isNoEsEmpresa && !isPET && !isCEX && !isNoContesta && !isLlamadaCortada && !isEscaladoNoFormado && !isReiteracion && !isMasivaAction &&
      (
        nMotivo.includes('conectividad') ||
        nSubMotivo.includes('incomunicacion') ||
        nSubMotivo.includes('navegacion') ||
        nSubMotivo.includes('cortes') ||
        nSubMotivo.includes('lentitud') ||
        nSubMotivo.includes('wifi') ||
        nSubMotivo.includes('router')
      ) &&
      !nMotivo.includes('movil') && !isPuestosMoviles;

    if (isFixedConnectivity) {
      const hasSync = /\b(sync|sincron|enlaz|olt|gpon|ont|fibra\s*(?:ok|up|down)|linea\s*(?:ok|caida|sincron|no\s*sincron)|los\s*rojo|luz\s*roja|led\s*rojo|parpadea|sin\s*senal)\b/.test(nCom);
      const hasPing = /\b(ping|latencia|paquetes|ip\s*fija|ip\s*wan|dhcp|naveg|tracert|velocidad|test\s*de\s*velocidad|caida\s*ppp|ppp|sesion|trafico|bip\s*up|re-?register|autofind|bloqueo\s*adm)\b/.test(nCom);
      const hasChecksMasivaOrd = /\b(masiva|mass|saf|ooss|ordenes|orden\s*comercial|incidencia[s]?\s*previa|no\s*sam|no\s*inc|no\s*averia|sin\s*masiva|sin\s*ordenes|sin\s*incidencias|igri)\b/.test(nCom);
      const hasReboot = /\b(reinici|reset|apag|desenchuf|encend|corriente|electrico|cableado|cable\s*de\s*red|latiguillo|cambia\s*de\s*puerto|puerto\s*lan)\b/.test(nCom);
      const cannotRebootReason = /\b(no\s*(?:esta|se\s*encuentra)\s*(?:en\s*el\s*local|junto|cerca|frente|en\s*oficina|alli)|no\s*enciende|no\s*tiene\s*luz|sin\s*corriente|fuera\s*de\s*oficina|no\s*puede\s*reiniciar|no\s*desea\s*reiniciar|en\s*horario\s*laboral|no\s*pueden\s*parar|trabajando|no\s*procede\s*reset|configuracion\s*especial|vpn|camaras)\b/.test(nCom);

      const diagCount = (hasSync ? 1 : 0) + (hasPing ? 1 : 0) + (hasChecksMasivaOrd ? 1 : 0);
      const isOpeningFixedSam = nAccion.includes('abierto averia') || allTickets.sams.length > 0;
      if (diagCount === 0 && cleanCom.length >= 15) {
        addFinding('media', 'FIJO_SIN_DESCARTES', 'Calidad Técnica', -14, 'Sin descartes de conectividad fija', 'No documenta comprobaciones clave (sincronismo/ONT, ping/IP, masivas/órdenes/incidencias).');
      } else if (isOpeningFixedSam && !hasChecksMasivaOrd) {
        addFinding('leve', 'SAM_SIN_DESCARTE_MASIVA_ORDENES', 'Calidad Técnica', -8, 'Falta descarte de masivas / órdenes / incidencias previas', 'Antes de abrir SAM es obligatorio comprobar y documentar que no hay masivas (SAF), órdenes comerciales (OOSS) ni incidencias abiertas.');
      } else if (diagCount === 1 && (isOpeningFixedSam || nAccion === 'resuelto')) {
        addFinding('leve', 'FIJO_DESCARTES_PARCIALES', 'Calidad Técnica', -6, 'Descartes técnicos básicos', 'Solo se registra 1 tipo de comprobación técnica; conviene incluir sincronismo, ping y verificación de masivas/órdenes.');
      }

      const onlyClientPreReboot = /\b(ya\s*(?:realizo|hizo|habia\s*(?:realizado|hecho)|reinicio|reseteo)\s*(?:el\s*)?(?:reinicio|reseteo|reset)|cliente\s*ya\s*(?:reinicio|reseteo))\b/.test(nCom) &&
        !/\b(se\s*(?:realiza|hace|vuelve\s*a)\s*(?:reinicio|reset)|realizamos\s*(?:reinicio|reset)|reiniciamos|cableado|latiguillo|fibra\s*conectada|prueba\s*con\s*cliente)\b/.test(nCom);
      const needsRebootCheck = isOpeningFixedSam || nAccion === 'resuelto' || nSubMotivo.includes('incomunicacion') || nSubMotivo.includes('navegacion') || nSubMotivo.includes('cortes');
      if (needsRebootCheck && onlyClientPreReboot) {
        addFinding('leve', 'FIJO_SOLO_REINICIO_PREVIO', 'Calidad Técnica', -7, 'Sin pruebas guiadas en llamada (solo reseteo previo del cliente)', 'El operador solo anota que el cliente "ya realizó reseteo", sin documentar verificación de cableado/LED específico ni prueba guiada en llamada.');
      } else if (needsRebootCheck && !hasReboot && !cannotRebootReason && !nSubMotivo.includes('configuracion')) {
        addFinding('leve', 'FIJO_SIN_REINICIO', 'Calidad Técnica', -8, 'No documenta reinicio eléctrico / pruebas físicas', 'No figura reinicio de router/ONT ni motivo válido por el que no se realizó.');
      }

      // Coherencia Incomunicación Total = voz + internet
      if (nSubMotivo.includes('incomunicacion total')) {
        const mentionsVoice = /\b(voz|telefono|llamada|fijo|centralita|extension|tono|no\s*llama|no\s*recibe|incomunicacion\s*total|sin\s*servicio\s*total|ambos\s*servicios)\b/.test(nCom);
        const mentionsInternetOnly = /\b(internet|wifi|naveg|datos|fibra|router)\b/.test(nCom) && !mentionsVoice;
        if (mentionsInternetOnly) {
          addFinding('leve', 'INCOMUNICACION_SOLO_DATOS', 'Coherencia', -6, 'Incomunicación Total sin mencionar voz', 'SubMotivo es "Incomunicación Total" (voz + datos), pero el comentario solo menciona internet/datos.');
        }
      }

      // Aviso informativo suave (0 pts) para "luz roja" + "sincroniza/ping ok" (confirmado por el usuario)
      const mentionsRedLight = /\b(luz\s*roja|led\s*rojo|piloto\s*rojo|en\s*rojo)\b/.test(nCom);
      const saysSyncAndPingOk = /\bsincroni[zs]a\b/.test(nCom) && /\bping\s*ok\b/.test(nCom) && !/\bno\s*sincroni/.test(nCom);
      if (mentionsRedLight && saysSyncAndPingOk) {
        addFinding('info', 'AVISO_LUZ_ROJA_SYNC_OK', 'Aviso Operativo', 0, 'Verificar: "luz roja" vs "sincroniza / ping ok"', 'Nota informativa (sin penalización): revisar si el cliente describe otro router o línea adicional.');
      }
    }

    // 5c. Voz IP / Centralita (MFE / MFD / ATEMP)
    const isVozIP =
      !isComercial && !isNoContesta && !isLlamadaCortada && !isEscaladoNoFormado && !isReiteracion && !isMasivaAction &&
      (nMotivo.includes('voz ip') || nMotivo.includes('voz tradicional') || nMotivo.includes('servicios centralita') || nMotivo.includes('operadora automatica'));
    if (isVozIP && cleanCom.length >= 15) {
      const hasVozChecks = /\b(extension|terminal|telefono|cabecera|centralita|broadsoft|tono|registrad|desvio|locucion|horario|grupo\s*de\s*salto|operadora|reinici|cable|switch|router|heco|sam|probamos|prueba\s*de\s*llamada)\b/.test(nCom);
      if (!hasVozChecks) {
        addFinding('leve', 'VOZIP_SIN_DETALLE', 'Calidad Técnica', -9, 'Falta detalle técnico de Voz IP / Centralita', 'No especifica terminales/extensiones afectadas, comprobación de registro ni pruebas realizadas.');
      }
    }

    // 5d. Móviles (MOV. EMP. / Datos móvil / Voz móvil / Cobertura / Roaming)
    const isDatosMovil = !isComercial && !isNoContesta && !isLlamadaCortada && !isEscaladoNoFormado && !isReiteracion &&
      (nMotivo.includes('datos movil') || nMotivo.includes('roaming') || (isMOV && /\b(no\s*navega|sin\s*datos|datos\s*movil|apn|roaming|velocidad|4g|5g)\b/.test(nCom)));
    const isVozMovil = !isComercial && !isNoContesta && !isLlamadaCortada && !isEscaladoNoFormado && !isReiteracion &&
      (nMotivo.includes('voz movil') || (isMOV && /\b(no\s*llama|no\s*recibe|no\s*entran\s*llamadas|no\s*salen\s*llamadas|cortes\s*en\s*llamadas)\b/.test(nCom))) && !isCobertura;

    if (isDatosMovil) {
      const checks = {
        alta: /\b(alta|linea\s*activa|en\s*alta|no\s*suspension|sin\s*suspension|no\s*restriccion|sin\s*restriccion)\b/.test(nCom),
        nam: /\bnam\s*[:=]?\s*[01]\b/.test(nCom),
        vlr: /\b(vlr|msc)\b/.test(nCom),
        internet: /\b(internet\s*1\s*-?\s*0|gprs|umts|apn|white\s*list|lista\s*blanca|reduccion\s*de\s*velocidad|bajada\s*de\s*velocidad|bono)\b/.test(nCom),
        reset: /\b(reset\s*global|reinici|modo\s*avion|busqueda\s*manual|seleccion\s*de\s*red|prueba\s*cruzada|cruce\s*de\s*sim)\b/.test(nCom)
      };
      const countDatos = Object.values(checks).filter(Boolean).length;

      // Regla NAM 1 → escalar al supervisor
      if (/\bnam\s*[:=]?\s*1\b/.test(nCom) && !/\b(supervisor|escal|n2|responsable)\b/.test(nCom)) {
        addFinding('media', 'MOV_NAM1_SIN_ESCALAR', 'Operativa Móvil', -14, 'NAM 1 sin escalado a supervisor', 'Cuando la línea presenta NAM 1 debe escalarse al supervisor.');
      }
      // Regla reducción de velocidad ya evaluada globalmente en 5a-ter (evita doble penalización)

      if (countDatos === 0 && cleanCom.length >= 15) {
        addFinding('media', 'MOV_DATOS_SIN_DESCARTES', 'Operativa Móvil', -14, 'Sin descartes de Datos Móviles', 'No documenta estado de línea (alta, NAM 0, VLR/MSC 34, internet 1-0, APN/white list) ni reset global/reinicio.');
      } else if (countDatos === 1) {
        addFinding('leve', 'MOV_DATOS_BASICO', 'Operativa Móvil', -6, 'Descartes de Datos Móviles incompletos', 'Conviene documentar aprovisionamiento (alta, NAM 0, VLR 34, APN/GPRS) y reset global/reinicio.');
      }
    }

    if (isVozMovil) {
      const hasReinicioMovil = /\b(reinici|apag|encend|modo\s*avion)\b/.test(nCom);
      const hasResetGlobal = /\b(reset\s*global|reseteo\s*global|reset\s*de\s*red|reprovision)\b/.test(nCom);
      const hasPruebaCruzada = /\b(prueba\s*cruzada|cruce\s*de\s*sim|otra\s*sim|otro\s*(?:terminal|movil|dispositivo)|esim|no\s*(?:tiene|dispone\s*de)\s*otro\s*(?:movil|terminal)|no\s*puede\s*hacer\s*cruce)\b/.test(nCom);
      const hasLineaCheck = /\b(alta|restriccion|suspension|desvio|buzon|nam\s*0|vlr|msc)\b/.test(nCom);

      const missingVoz = [];
      if (!hasReinicioMovil) missingVoz.push('reinicio de móvil');
      if (!hasResetGlobal) missingVoz.push('reset global');
      if (!hasPruebaCruzada) missingVoz.push('prueba cruzada');

      if (missingVoz.length === 3 && !hasLineaCheck && cleanCom.length >= 15) {
        addFinding('media', 'MOV_VOZ_SIN_PRUEBAS', 'Operativa Móvil', -15, 'Faltan pruebas obligatorias de Voz Móvil', 'En voz móvil (no llama/no recibe) se exige reinicio de móvil, reset global y prueba cruzada (o indicar motivo si no es posible).');
      } else if (missingVoz.length >= 2 && (nAccion.includes('abierto averia') || nAccion.includes('egrim') || nAccion === 'resuelto')) {
        addFinding('leve', 'MOV_VOZ_PRUEBAS_PARCIALES', 'Operativa Móvil', -8, `Pruebas de Voz Móvil incompletas (falta: ${missingVoz.join(', ')})`, 'Documenta reinicio de móvil, reset global y prueba cruzada.');
      }
    }

    // 5e. Cobertura Móvil (IGRI + dirección + 🚨 Regla 30 días)
    if (isCobertura && !isComercial && !isNoContesta && !isLlamadaCortada && !isReiteracion) {
      const hasIgri = /\b(igri|masiva|inc-\d+|sin\s*incidencias\s*en\s*zona|antena|estacion\s*base)\b/.test(nCom);
      const hasUbicacion = /\b(direccion|calle|c\/|av\.|avenida|plaza|municipio|localidad|cp\s*\d{5}|codigo\s*postal|poblacion|provincia|poligono|nave|edificio|exterior|interior|fuera\s*del\s*edificio)\b/.test(nCom);

      // 🚨 Regla de los 30 días: si lleva > 30 días / más de 1 mes / meses / años / siempre → NO abrir REC ni hacer pruebas
      const over30Days =
        /\b(mas\s*de\s*(?:un\s*mes|1\s*mes|30\s*dias)|hace\s*(?:[2-9]|\d{2,})\s*meses|hace\s*(?:un\s*ano|1\s*ano|[2-9]\s*anos|varios\s*meses)|desde\s*siempre|siempre\s*(?:ha\s*tenido|tienen|tuvieron|hubo)\s*(?:mala\s*)?cobertura|desde\s*hace\s*(?:meses|anos|mas\s*de\s*30\s*dias|mas\s*de\s*un\s*mes))\b/.test(nCom);
      const openedRecOrCoverageFault = allTickets.recs.length > 0 || nAccion.includes('egrim') || nAccion.includes('abierto averia');

      if (over30Days && openedRecOrCoverageFault) {
        addFinding('grave', 'COBERTURA_MAS_30_DIAS', 'Operativa Móvil', -22, '🚨 REC/Avería de cobertura con > 30 días', 'Por operativa, solo se realizan pruebas y se abre REC si la incidencia de cobertura tiene menos de 30 días.');
      }

      if (openedRecOrCoverageFault) {
        if (!hasIgri) {
          addFinding('leve', 'COBERTURA_SIN_IGRI', 'Operativa Móvil', -7, 'Cobertura sin verificación IGRI', 'En cobertura móvil debe consultarse IGRI (y citar el código de masiva si existe).');
        }
        if (!hasUbicacion) {
          addFinding('leve', 'COBERTURA_SIN_UBICACION', 'Operativa Móvil', -6, 'Cobertura sin dirección/municipio', 'Documenta dirección/municipio exacto, líneas afectadas y si ocurre en interior/exterior.');
        }
      }
      // Verificar que en móviles no se haya puesto SAM en lugar de REC para cobertura
      if (isMOV && allTickets.sams.length > 0 && allTickets.recs.length === 0 && !/\b(fibra|router|fijo|centralita)\b/.test(nCom)) {
        addFinding('media', 'MOV_CODIGO_NO_REC', 'Operativa Móvil', -12, 'Código no REC en avería móvil', 'En móviles el único código de avería válido es REC-... (EGRIM).');
      }
    }

    // 5f. Llamada cortada → obligación de intentar rellamar
    if (isLlamadaCortada && tiempo >= 20) {
      const triedCallback = /\b(rellam|devuelv[eo]\s*llamada|se\s*(?:intenta|vuelve\s*a)\s*(?:llamar|contactar)|llamamos\s*de\s*nuevo|no\s*contesta\s*a\s*la\s*rellamada|se\s*llama\s*al\s*cliente|buzon|comunica|cliente\s*cuelga|cuelga\s*(?:el\s*cliente|rapido|inmediatamente)|llamada\s*muda|no\s*se\s*escucha|corta\s*al\s*contestar)\b/.test(nCom);
      if (!triedCallback) {
        addFinding('media', 'CORTADA_SIN_RELLAMADA', 'Operativa General', -10, 'Llamada cortada sin intento de rellamada', 'Si se corta una llamada con conversación previa, es obligatorio intentar rellamar y documentarlo.');
      }
    }

    // =========================================================================
    // 6. COHERENCIA DE TIPIFICACIÓN Y ALERTA MEDIA DE TIEMPO
    // =========================================================================
    // 6a. Incoherencias claras entre Motivo / SubMotivo / Acción y Comentario
    if (nMotivo.includes('conectividad') && nSubMotivo.includes('configuracion router') && nAccion === 'resuelto') {
      const looksWrong = /\b(factura|impago|falta\s*de\s*pago|cobro|tarifa|contrato|baja\s*comercial|portabilidad|esim|cobertura\s*movil|rec-\d+)\b/.test(nCom) &&
        !/\b(router|wifi|puerto|dmz|ip\s*fija|nat|dhcp|lan|vlan|contrasena\s*wifi)\b/.test(nCom);
      if (looksWrong) {
        addFinding('media', 'TIPIFICACION_INCOHERENTE', 'Coherencia', -14, 'Tipificación incoherente con el comentario', `Se tipificó "${motivo} / ${subMotivo} / ${accion}" en una gestión que no corresponde a configuración de router.`);
      }
    }

    if (nMotivo.includes('voz movil') && /\b(router|fibra|ont|wifi|movistar\s*\+|decodificador)\b/.test(nCom) && !/\b(movil|sim|llamada\s*movil|numero\s*movil)\b/.test(nCom)) {
      addFinding('media', 'MOTIVO_VOZ_MOVIL_EN_FIJO', 'Coherencia', -14, 'Motivo "Voz Móvil" usado en incidencia fija', 'El comentario describe un problema de router/fibra/TV pero se tipificó como Voz Móvil.');
    }

    if (nMotivo.includes('conectividad') && nSubMotivo.includes('incomunicacion') && /\b(movistar\s*\+|decodificador|deco\b|canales|television|tv)\b/.test(nCom) && !/\b(sin\s*internet|no\s*navega|router\s*caido|sin\s*linea\s*fija)\b/.test(nCom)) {
      addFinding('media', 'MOTIVO_INCOMUNICACION_EN_TV', 'Coherencia', -12, 'Incomunicación Total usada para Movistar TV', 'El caso trata sobre TV/Decodificador, no sobre una Incomunicación Total.');
    }

    // Contradicción "no masivas" + "se asesora de masiva" sin código INC-
    if (/\b(no\s*masiva|sin\s*masiva|no\s*mass)\b/.test(nCom) && /\b(asesora\s*(?:de\s*)?masiva|averia\s*masiva|afectado\s*por\s*masiva)\b/.test(nCom) && allTickets.masivas.length === 0) {
      addFinding('media', 'CONTRADICCION_MASIVA', 'Coherencia', -12, 'Contradicción de masiva sin código INC', 'El comentario indica "no masiva" pero luego asesora por avería masiva sin código INC-.');
    }

    if (isMasivaAction && allTickets.masivas.length === 0 && !/\b(masiva|incidencia\s*general|igri)\b/.test(nCom)) {
      addFinding('leve', 'MASIVA_SIN_CODIGO', 'Tickets / SPU', -8, 'Avería Masiva sin código INC/IGRI', 'Se tipificó Avería Masiva pero no se documenta el código de la masiva en el comentario.');
    }

    // 6b. Alerta media de Tiempo (calibrado según indicación del usuario)
    if (tiempo > 0 && tiempo <= 15 && (openedActionableTicket || cleanCom.length >= 120)) {
      addFinding('media', 'TIEMPO_MUY_CORTO', 'Coherencia Tiempo', -10, `Alerta media: duración muy corta (${tiempo}s)`, `Solo ${tiempo}s de llamada para una gestión extensa o apertura de ticket (posible SPU abierto a posteriori).`);
    } else if (isNoContesta && tiempo > 240 && cleanCom.length < 70) {
      addFinding('media', 'TIEMPO_ALTO_NO_CONTESTA', 'Coherencia Tiempo', -10, `Alerta media: ${Math.round(tiempo / 60)} min en "${accion}"`, `Llamada de ${tiempo}s tipificada como "${accion}" con comentario mínimo.`);
    } else if (tiempo >= 480 && cleanCom.length < 55 && !isNoContesta && !isLlamadaCortada) {
      addFinding('media', 'TIEMPO_ALTO_SIN_GESTION', 'Coherencia Tiempo', -10, `Alerta media: ${Math.round(tiempo / 60)} min con comentario mínimo`, `Llamada larga (${tiempo}s) documentada con solo ${cleanCom.length} caracteres útiles.`);
    }

    // =========================================================================
    // CÁLCULO FINAL DE % EFICACIA (0% - 100%)
    // =========================================================================
    const totalDeductions = findings.reduce((acc, f) => acc + (f.points < 0 ? f.points : 0), 0);
    let score = 100 + totalDeductions;

    // Bonus leve de rigor (+2 a +4, tope 100) si tiene excelente documentación técnica sin faltas graves
    const graveCount = findings.filter(f => f.severity === 'grave').length;
    const mediaCount = findings.filter(f => f.severity === 'media').length;
    const leveCount = findings.filter(f => f.severity === 'leve').length;

    if (graveCount === 0 && mediaCount === 0 && cleanCom.length >= 140) {
      score = Math.min(100, score + 2);
    }

    // Tope de seguridad: si hay al menos 1 Falta Grave, el puntaje nunca puede superar 74%
    if (graveCount >= 1) score = Math.min(score, 74);
    if (graveCount >= 2) score = Math.min(score, 52);

    // Piso realista (como el ~14% que mencionó el usuario para los peores casos)
    score = Math.max(8, Math.min(100, Math.round(score)));

    let nivel = 'Excelente';
    let nivelKey = 'excelente';
    if (score < 50) {
      nivel = 'Crítico';
      nivelKey = 'critico';
    } else if (score < 70) {
      nivel = 'Mejorable';
      nivelKey = 'mejorable';
    } else if (score < 85) {
      nivel = 'Aceptable';
      nivelKey = 'aceptable';
    }

    // Ticket principal para mostrar en la tabla
    const ticketDisplay =
      incidenciaCol ||
      hecoCol ||
      allTickets.sams[0] ||
      allTickets.hecos[0] ||
      allTickets.recs[0] ||
      allTickets.pets[0] ||
      allTickets.indicos[0] ||
      allTickets.argonautas[0] ||
      allTickets.masivas[0] ||
      allTickets.cps[0] ||
      '—';

    const ticketSource =
      incidenciaCol ? 'col-inc' :
      hecoCol ? 'col-heco' :
      ticketDisplay !== '—' ? 'solo-texto' : 'ninguno';

    const negativeFindings = findings.filter(f => f.points < 0);
    const summaryText = negativeFindings.length === 0
      ? 'Cumple operativa SPU'
      : negativeFindings.map(f => f.title.replace(/^🚨\s*/, '')).join(' · ');

    return {
      score,
      nivel,
      nivelKey,
      graveCount,
      mediaCount,
      leveCount,
      findings,
      negativeFindings,
      summaryText,
      ticketDisplay,
      ticketSource,
      allTickets,
      flags: {
        isMFE,
        isATEMP,
        isMOV,
        isOutbound,
        isUnify,
        isBroadSoft,
        isPET,
        isCEX,
        isComercial,
        isReiteracion,
        emailExempt: emailExemptReasons.length > 0,
        emailExemptReasons
      },
      tiempoSeconds: tiempo,
      operador
    };
  }

  // Exportar tanto para navegador como para Node/evaluadores JS
  root.SPUAuditor = {
    auditCall,
    parseSeconds,
    extractTickets,
    norm
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.SPUAuditor;
  }
})(typeof window !== 'undefined' ? window : globalThis);