/* ============================================================================
 * sample_data.js — Dataset de demostración realista (MFE / MFD / ATEMP / MOV. EMP.)
 * Representa casos desde ~14% (crítico) hasta ~98% (excelente) para probar la app.
 * ============================================================================ */
window.SPU_SAMPLE_ROWS = [
  {
    usuario: '6095', nombre: 'Víctor Quispe (Demo)', fechaInicio: '27/11/2026 08:15:10', fechaFin: '27/11/2026 08:24:40',
    tipoCliente: '', servicio: 'MFE', origen: 'CPSA', skill: '1010',
    abonado: '913450120', llamante: '612345678', contacto: '612345678', ce: '913450100',
    idFiscal: 'B81234567', nombreCliente: 'JORDI MARTINEZ', motivo: 'Conectividad Empresas', subMotivo: 'Incomunicación Total',
    tipoCaso: 'Avería', accion: 'Abierto Avería', solucion: '', heco: '', incidencia: '20261127001452',
    codCliente: '458912',
    comentario: 'MFE | Cliente indica que se ha quedado sin internet ni voz fija en la oficina. Comprobamos en OLT: no sincroniza, sin ping, no masivas, no ordenes comerciales, no incidencias previas. Realizamos reinicio eléctrico de router y ONT, persiste sin servicio (luz roja en ONT). Se abre SAM 20261127001452. PC: Jordi Martinez, TC: 612345678, HC: 09:00 a 18:00. Correo: jordi.martinez@empresa-demo.es',
    unify: '0', broadSoft: '1', tiempo: '570'
  },
  {
    usuario: '6474', nombre: 'Jhover Alonzo (Demo)', fechaInicio: '27/11/2026 08:40:00', fechaFin: '27/11/2026 08:48:30',
    tipoCliente: '', servicio: 'MOV. EMP.', origen: 'CPSA', skill: '4930',
    abonado: '645889900', llamante: '645889900', contacto: '645889900', ce: '',
    idFiscal: 'B28991122', nombreCliente: 'CARLOS RUIZ', motivo: 'Datos móvil', subMotivo: 'No navega',
    tipoCaso: '', accion: 'Resuelto', solucion: '', heco: '', incidencia: '', codCliente: '',
    comentario: 'MOV. EMP. | Cliente indica que no navega con datos móviles. Verificamos línea en alta, no suspensión, no restricción, NAM 0, VLR & MSC 34, internet 1-0 y datos GPRS/UMTS de alta, no reducción de velocidad, white list ok, APN ok. Realizamos reset global y reinicio de móvil; tras encender cliente confirma que ya navega correctamente. Correo: carlos.ruiz@logistica-demo.es',
    unify: '0', broadSoft: '0', tiempo: '510'
  },
  {
    usuario: '6593', nombre: 'Diego Atoche (Demo)', fechaInicio: '27/11/2026 09:05:12', fechaFin: '27/11/2026 09:11:42',
    tipoCliente: '', servicio: 'ATEMP', origen: 'CPSA', skill: '4924',
    abonado: '933022558', llamante: '679432283', contacto: '679432283', ce: '',
    idFiscal: 'B66195892', nombreCliente: 'ALBERTO GOMEZ', motivo: 'Comercial', subMotivo: 'Productos - Servicios',
    tipoCaso: '', accion: 'Asesoramiento', solucion: '', heco: '', incidencia: '', codCliente: '',
    comentario: 'ATEMP | Cliente consulta sobre alta de nuevo bono de datos y ampliación de líneas adicionales en contrato. Se asesora que es consulta comercial y se informa canal comercial de empresas.',
    unify: '0', broadSoft: '0', tiempo: '390'
  },
  {
    usuario: '6210', nombre: 'Lucía Paredes (Demo)', fechaInicio: '27/11/2026 09:18:00', fechaFin: '27/11/2026 09:24:10',
    tipoCliente: '', servicio: 'MFD', origen: 'CPSA', skill: '1011',
    abonado: '917654321', llamante: '917654321', contacto: '600112233', ce: '917654300',
    idFiscal: 'A28112233', nombreCliente: 'MARIA LOPEZ', motivo: 'Desvíos', subMotivo: 'Activación desvío',
    tipoCaso: '', accion: 'Registro HECO', solucion: '', heco: '26V11270089', incidencia: '', codCliente: '312045',
    comentario: 'MFD | Cliente solicita activar desvío incondicional de cabecera 917654300 al móvil 600112233. Pasa protocolo de seguridad: interlocutor autorizado en ficha y llama desde línea de empresa (2/3). Se genera boletín HECO 26V11270089. PC: Maria Lopez, TC: 600112233, HC: 08:30 a 17:30.',
    unify: '0', broadSoft: '1', tiempo: '370'
  },
  {
    usuario: '6301', nombre: 'Raúl Mendoza (Demo)', fechaInicio: '27/11/2026 09:32:00', fechaFin: '27/11/2026 09:32:05',
    tipoCliente: '', servicio: 'MFE', origen: 'CPSA', skill: '1010',
    abonado: '963313953', llamante: '692142532', contacto: '692142532', ce: '692142533',
    idFiscal: 'B46001122', nombreCliente: 'ca', motivo: 'Conectividad Empresas', subMotivo: 'Incomunicación Total',
    tipoCaso: '', accion: 'Resuelto', solucion: '', heco: '', incidencia: '', codCliente: '9633139',
    comentario: 'incomunicacion total. se genera averia 20261127009876',
    unify: '0', broadSoft: '1', tiempo: '5'
  },
  {
    usuario: '6412', nombre: 'Yoseph Vargas (Demo)', fechaInicio: '27/11/2026 09:50:00', fechaFin: '27/11/2026 09:56:20',
    tipoCliente: '', servicio: 'MFE', origen: 'CPSA', skill: '1010',
    abonado: '944112233', llamante: '655443322', contacto: '655443322', ce: '944112200',
    idFiscal: 'B95443322', nombreCliente: 'JAVIER ETXEBARRIA', motivo: 'Desvíos', subMotivo: 'Activación desvío',
    tipoCaso: '', accion: 'Resuelto HECO', solucion: '', heco: '26V11270120', incidencia: '', codCliente: '782341',
    comentario: 'MFE | Cliente pide activar desvío de la cabecera al 655443322 por salida de oficina. Se activa desvío y se deja HECO 26V11270120. PC: Javier, TC: 655443322, HC: 09 a 18h.',
    unify: '0', broadSoft: '1', tiempo: '380'
  },
  {
    usuario: '6508', nombre: 'Ángel García (Demo)', fechaInicio: '27/11/2026 10:12:00', fechaFin: '27/11/2026 10:19:40',
    tipoCliente: '', servicio: 'MOV. EMP.', origen: 'CPSA', skill: '4930',
    abonado: '633998877', llamante: '633998877', contacto: '633998877', ce: '',
    idFiscal: 'B11223344', nombreCliente: 'PEDRO SANCHEZ', motivo: 'Cobertura Móvil', subMotivo: 'Sin cobertura interior',
    tipoCaso: '', accion: 'eGrim', solucion: '', heco: '', incidencia: '', codCliente: '',
    comentario: 'MOV. EMP. | Cliente indica que tiene mala cobertura dentro de la nave desde hace más de 3 meses (siempre ha tenido mala cobertura). Se abre REC-7500890 para revisión de cobertura.',
    unify: '0', broadSoft: '0', tiempo: '460'
  },
  {
    usuario: '6615', nombre: 'Hugo Morales (Demo)', fechaInicio: '27/11/2026 10:30:00', fechaFin: '27/11/2026 10:39:15',
    tipoCliente: '', servicio: 'ATEMP', origen: 'CPSA', skill: '4924',
    abonado: '954123456', llamante: '611223344', contacto: '611223344', ce: '',
    idFiscal: 'B41223344', nombreCliente: 'SONIA', motivo: 'Conectividad', subMotivo: 'No navega',
    tipoCaso: '', accion: 'Abierto Avería', solucion: '', heco: '', incidencia: '20261127003311', codCliente: '',
    comentario: 'ATEMP | se genera averia',
    unify: '0', broadSoft: '0', tiempo: '555'
  },
  {
    usuario: '6180', nombre: 'Patricia León (Demo)', fechaInicio: '27/11/2026 10:45:00', fechaFin: '27/11/2026 10:50:10',
    tipoCliente: '', servicio: 'ATEMP', origen: 'CPSA', skill: '4924',
    abonado: '900111002', llamante: '600999112', contacto: '600999112', ce: '',
    idFiscal: '900111002', nombreCliente: '112 POLICIA LOCAL', motivo: 'Conectividad', subMotivo: 'Planta externa',
    tipoCaso: '', accion: 'Boletín G1', solucion: '', heco: '', incidencia: 'PET20261127045', codCliente: '',
    comentario: 'ATEMP | Llama Policía Local avisando de cable telefónico caído sobre la vía pública en Av. Andalucía 14, Málaga. Se crea boletín PET20261127045 con prioridad por riesgo vial.',
    unify: '0', broadSoft: '0', tiempo: '310'
  },
  {
    usuario: '6615', nombre: 'Hugo Morales (Demo)', fechaInicio: '27/11/2026 11:02:00', fechaFin: '27/11/2026 11:06:15',
    tipoCliente: '', servicio: 'ATEMP', origen: 'CPSA', skill: '4924',
    abonado: '900111002', llamante: '622110099', contacto: '622110099', ce: '',
    idFiscal: 'X00000000', nombreCliente: 'AYUNTAMIENTO', motivo: 'Conectividad', subMotivo: 'Planta externa',
    tipoCaso: '', accion: 'Boletín G1', solucion: '', heco: '', incidencia: '', codCliente: '',
    comentario: 'ATEMP | Ayuntamiento informa tapa de arqueta rota en Calle Mayor 8. Se registra PET20261127088.',
    unify: '0', broadSoft: '0', tiempo: '255'
  },
  {
    usuario: '6210', nombre: 'Lucía Paredes (Demo)', fechaInicio: '27/11/2026 11:15:00', fechaFin: '27/11/2026 11:19:00',
    tipoCliente: '', servicio: 'MFE', origen: 'AGENDADA', skill: '1010',
    abonado: '934567890', llamante: '677889900', contacto: '677889900', ce: '934567800',
    idFiscal: 'B61234567', nombreCliente: 'ELENA TORRES', motivo: 'Conectividad Empresas', subMotivo: 'No navega',
    tipoCaso: '', accion: 'Reiteración Avería', solucion: '', heco: '', incidencia: '', codCliente: '509812',
    comentario: 'MFE | Llamada saliente de seguimiento. Cliente sigue sin servicio, se reitera SAM 20261126008812 ya abierta y se confirma disponibilidad de contacto en horario comercial.',
    unify: '0', broadSoft: '1', tiempo: '240'
  },
  {
    usuario: '6474', nombre: 'Jhover Alonzo (Demo)', fechaInicio: '27/11/2026 11:30:00', fechaFin: '27/11/2026 11:37:00',
    tipoCliente: '', servicio: 'MFE', origen: 'CPSA', skill: '1010',
    abonado: '918887766', llamante: '688776655', contacto: '688776655', ce: '',
    idFiscal: 'A28554433', nombreCliente: 'FERNANDO DIAZ', motivo: 'Conectividad Empresas', subMotivo: 'Cortes',
    tipoCaso: '', accion: 'Abierto Avería', solucion: '', heco: '', incidencia: '20261127005599', codCliente: '',
    comentario: 'MFE | Cliente Unify con cortes intermitentes de conectividad. Verificamos OLT: múltiples re-register, no masivas, no ordenes, no incidencias previas. Realizamos reinicio eléctrico de router, continúan cortes. Se abre SAM 20261127005599. PC: Fernando Diaz, TC: 688776655, HC: 09:00 a 19:00. Correo: fdiaz@unify-corp.es',
    unify: '1', broadSoft: '0', tiempo: '420'
  },
  {
    usuario: '6593', nombre: 'Diego Atoche (Demo)', fechaInicio: '27/11/2026 11:45:00', fechaFin: '27/11/2026 11:51:30',
    tipoCliente: '', servicio: 'ATEMP', origen: 'CPSA', skill: '4924',
    abonado: '912223344', llamante: '699112233', contacto: '699112233', ce: '',
    idFiscal: 'B80112233', nombreCliente: 'ROBERTO GIL', motivo: 'Circuitos Especiales', subMotivo: 'Incidencia CEX',
    tipoCaso: '', accion: 'Transferencia', solucion: '', heco: '', incidencia: '', codCliente: '',
    comentario: 'ATEMP | Cliente consulta por caída de circuito especial. Se transfiere al área correspondiente. Correo: No procede CEX.',
    unify: '0', broadSoft: '0', tiempo: '390'
  },
  {
    usuario: '6095', nombre: 'Víctor Quispe (Demo)', fechaInicio: '27/11/2026 12:00:00', fechaFin: '27/11/2026 12:06:10',
    tipoCliente: '', servicio: 'ATEMP', origen: 'CPSA', skill: '4924',
    abonado: '961112233', llamante: '644556677', contacto: '644556677', ce: '',
    idFiscal: 'B98112233', nombreCliente: 'CAMARA VALENCIA', motivo: 'Conectividad', subMotivo: 'Lentitud',
    tipoCaso: '', accion: 'Asesoramiento', solucion: '', heco: '', incidencia: '', codCliente: '',
    comentario: 'ATEMP | Cliente comenta que ve luz roja en router pero revisando su línea principal sincroniza, ping ok, no masivas, no incidencias previas. Se realiza reinicio eléctrico del equipo y se verifica que navega correctamente; se explica revisar si tiene otro router secundario. Correo: soporte@camara-demo.es',
    unify: '0', broadSoft: '0', tiempo: '370'
  },
  {
    usuario: '6412', nombre: 'Yoseph Vargas (Demo)', fechaInicio: '27/11/2026 12:15:00', fechaFin: '27/11/2026 12:20:00',
    tipoCliente: '', servicio: 'MOV. EMP.', origen: 'CPSA', skill: '4930',
    abonado: '650123456', llamante: '650123456', contacto: '650123456', ce: '',
    idFiscal: 'B78901234', nombreCliente: 'ANDRES SALAS', motivo: 'Voz Móvil', subMotivo: 'No recibe llamadas',
    tipoCaso: '', accion: 'Resuelto', solucion: '', heco: '', incidencia: '', codCliente: '',
    comentario: 'MOV. EMP. | Cliente indica que no recibe llamadas. Revisamos línea en alta sin restricciones. Se le indica probar más tarde. Correo electrónico para encuesta: Aplica / No aplica.',
    unify: '0', broadSoft: '0', tiempo: '300'
  }
];