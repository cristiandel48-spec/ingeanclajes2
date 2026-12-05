// Texto del «Acuerdo de autorización, licencia y condiciones de uso de
// software de gestión empresarial».
//
// Vive aquí, en la función, y no en la aplicación: lleva nombres y cédulas, y
// lo que va en la aplicación lo puede leer cualquiera que abra el sitio. La
// página de firma lo recibe solo si trae un enlace válido.
//
// Los datos de las partes NO están en el código: llegan de los secretos de la
// función (ver supabase/acuerdo.env.ejemplo). Lo que falte sale como
// «[POR COMPLETAR]» y, mientras quede alguno, la función no deja firmar.
//
// BORRADOR. Debe revisarlo un abogado antes de firmarse.
//
// Este archivo no usa nada de Deno a propósito: así lo pueden leer también
// las pruebas (src/lib/acuerdoLicencia.test.js).

// v1: período de transición de 3 meses. Lo firmó solo el titular el
// 2026-12-04 y quedó sin efecto al cambiar el plazo; sus archivos se
// conservan en la carpeta «licencia-v1» del almacenamiento.
// v2: período de transición de 7 días.
// v3: sin uso gratuito despues de la firma; preaviso de cierre de 10 dias y
// entrega de los datos por el titular (sin periodo de consulta posterior).
export const VERSION_ACUERDO = "licencia-v3";
export const FALTA = "[POR COMPLETAR]";

// Plazos del acuerdo. Son una propuesta razonable, no una exigencia legal:
// se pueden cambiar aquí antes de que firme la primera parte.
export const PLAZOS = {
  diasPreaviso: 10,
  diasSubsanar: 5,
  diasSupresion: 60,
  aniosConfidencialidad: 5,
};

export type DatosAcuerdo = {
  titularNombre?: string;
  titularCedula?: string;
  titularDomicilio?: string;
  titularCorreo?: string;
  empresaRazonSocial?: string;
  empresaNit?: string;
  empresaDomicilio?: string;
  representanteNombre?: string;
  representanteCedula?: string;
  fechaInicioUso?: string;
};

export type Seccion = { titulo: string; parrafos: string[] };
export type Acuerdo = { version: string; titulo: string; secciones: Seccion[] };

const o = (v?: string) => (String(v ?? "").trim() || FALTA);

export function armarAcuerdo(d: DatosAcuerdo): Acuerdo {
  const titular = o(d.titularNombre);
  const empresa = o(d.empresaRazonSocial);
  const rep = o(d.representanteNombre);
  const P = PLAZOS;

  const secciones: Seccion[] = [
    {
      titulo: "PARTES",
      parrafos: [
        `EL TITULAR: ${titular}, mayor de edad, identificado con cédula de ciudadanía No. ${o(d.titularCedula)}, domiciliado en ${o(d.titularDomicilio)}, quien obra en nombre propio, en calidad de autor y desarrollador del software objeto de este documento.`,
        `LA EMPRESA: ${empresa}, sociedad identificada con NIT ${o(d.empresaNit)}, con domicilio en ${o(d.empresaDomicilio)}, representada por ${rep}, mayor de edad, identificada con cédula de ciudadanía No. ${o(d.representanteCedula)}, quien declara obrar en calidad de representante legal y contar con facultades suficientes para suscribir este documento, según el certificado de existencia y representación legal de la sociedad.`,
        "EL TITULAR y LA EMPRESA se denominan conjuntamente «las Partes», y han convenido el presente Acuerdo, que se rige por las consideraciones y cláusulas siguientes.",
      ],
    },
    {
      titulo: "CONSIDERACIONES",
      parrafos: [
        "1. EL TITULAR concibió, diseñó y programó personalmente, durante aproximadamente un (1) año, con sus propios conocimientos, tiempo y recursos, un software de gestión empresarial (en adelante, «el Software») que incluye, entre otros, módulos de gestión de cotizaciones, ejecución y seguimiento de obras, administración de proyectos, gestión de clientes, y seguimiento de actividades y procesos operativos.",
        `2. LA EMPRESA utiliza el Software en su operación desde ${o(d.fechaInicioUso)}, con el conocimiento y la autorización de EL TITULAR, a título gratuito.`,
        "3. Las Partes declaran, según su leal saber y entender, que a la fecha: (i) entre ellas no se celebró por escrito contrato de trabajo, de prestación de servicios ni de obra por encargo cuyo objeto fuera el desarrollo del Software; (ii) EL TITULAR no ha recibido remuneración por dicho desarrollo; y (iii) no se ha suscrito documento alguno de compraventa del Software ni de transferencia de los derechos patrimoniales de autor sobre él.",
        "4. EL TITULAR estima que el valor económico del desarrollo supera los cuarenta millones de pesos colombianos (COP $40.000.000). Esta cifra es una estimación unilateral de EL TITULAR, con fines meramente informativos: no es un avalúo certificado, no es un precio y no constituye reconocimiento de deuda alguna por parte de LA EMPRESA.",
        "5. Los términos de uso y la política de tratamiento de datos que las personas usuarias aceptan al ingresar al sistema regulan la relación entre LA EMPRESA y cada usuario. No regulan la titularidad del Software ni las condiciones en que LA EMPRESA puede utilizarlo, materias que son objeto del presente Acuerdo.",
        "6. Las Partes desean regularizar el uso del Software, dar certeza sobre los derechos de cada una y prevenir controversias futuras, con independencia de cualquier circunstancia personal o ajena a la relación aquí regulada.",
      ],
    },
    {
      titulo: "CLÁUSULA PRIMERA. DEFINICIONES",
      parrafos: [
        "«Software»: el programa de computador descrito en las consideraciones, en código fuente y código objeto, incluidas su arquitectura, estructura de datos, interfaces, diseño, documentación técnica, actualizaciones y versiones posteriores.",
        "«Servicio»: la puesta a disposición del Software en línea para LA EMPRESA, incluida la infraestructura de alojamiento y bases de datos sobre la que opera.",
        "«Datos de la Empresa»: toda la información que LA EMPRESA o sus usuarios hayan registrado o registren en el Software, tal como clientes, cotizaciones, obras, proyectos, personal, nómina, documentos, fotografías, informes y registros de actividad, así como los documentos generados a partir de ella.",
        "«Usuarios Autorizados»: las personas a quienes LA EMPRESA asigne una cuenta para usar el Software en labores propias de LA EMPRESA.",
      ],
    },
    {
      titulo: "CLÁUSULA SEGUNDA. OBJETO Y ALCANCE DE LA AUTORIZACIÓN DE USO",
      parrafos: [
        "EL TITULAR concede a LA EMPRESA una autorización de uso del Software no exclusiva, intransferible, temporal y limitada a la operación interna de LA EMPRESA por medio de sus Usuarios Autorizados, en la modalidad de acceso en línea, durante la vigencia y en las condiciones de este Acuerdo.",
        "El uso del Software requiere autorización expresa de su titular. La autorización aquí concedida se limita a las formas de uso expresamente previstas en este Acuerdo; toda modalidad no mencionada se entiende no autorizada.",
        "La autorización no comprende la entrega del código fuente, ni el derecho a reproducir, distribuir, modificar, adaptar, traducir, sublicenciar, arrendar, comercializar o poner el Software a disposición de terceros.",
      ],
    },
    {
      titulo: "CLÁUSULA TERCERA. PROPIEDAD INTELECTUAL",
      parrafos: [
        "3.1. El Software es una obra protegida por el derecho de autor en los términos de la Ley 23 de 1982, la Decisión Andina 351 de 1993 y las normas que las modifican y reglamentan. EL TITULAR, como autor, conserva los derechos morales y los derechos patrimoniales que legalmente le correspondan sobre el código fuente y objeto, la arquitectura, la estructura, las bases de datos en cuanto a su diseño, las interfaces y los demás componentes originales del Software.",
        "3.2. Este Acuerdo no constituye compraventa del Software ni transferencia, total o parcial, de derechos patrimoniales de autor. Cualquier transferencia de esos derechos deberá constar en un contrato escrito e independiente que así lo exprese.",
        "3.3. El uso gratuito anterior o posterior a la firma de este Acuerdo no se interpretará como licencia perpetua o irrevocable, ni como transferencia de derechos, ni como renuncia de EL TITULAR a derecho alguno.",
        "3.4. LA EMPRESA se abstendrá de descompilar, desensamblar o aplicar ingeniería inversa al Software, de eludir sus medidas de protección y de permitir que terceros lo hagan, salvo en los casos en que la ley lo autorice expresamente.",
        "3.5. Pertenecen a LA EMPRESA, y no a EL TITULAR: los Datos de la Empresa; su nombre, marcas, logotipos y demás signos distintivos; y los documentos, plantillas y contenidos propios de su actividad que haya incorporado al Software. EL TITULAR no adquiere derecho alguno sobre ellos.",
        "3.6. EL TITULAR podrá utilizar, licenciar o desarrollar el Software para sí o para terceros, siempre que no emplee los Datos de la Empresa, sus signos distintivos ni su información confidencial.",
        "3.7. Nada de lo dispuesto en este Acuerdo se entenderá como revocación unilateral de derechos que cualquiera de las Partes hubiere adquirido válidamente mediante documento escrito anterior. Si alguna de las Partes conserva un documento de esa naturaleza, lo pondrá en conocimiento de la otra para que sea tenido en cuenta.",
      ],
    },
    {
      titulo: "CLÁUSULA CUARTA. AUSENCIA DE REMUNERACIÓN POR EL DESARROLLO ORIGINAL",
      parrafos: [
        "4.1. Las Partes dejan constancia de que el desarrollo original del Software no ha sido remunerado ni pagado por LA EMPRESA, y de que LA EMPRESA no ha adquirido el Software ni ha pagado precio alguno por él.",
        "4.2. El uso que LA EMPRESA ha hecho del Software hasta la fecha de firma de este Acuerdo se entiende autorizado por EL TITULAR a título gratuito. En consecuencia, EL TITULAR no cobrará suma alguna por ese uso anterior, y LA EMPRESA reconoce que esa gratuidad no le confirió la propiedad del Software ni un derecho a seguir usándolo sin sujeción a este Acuerdo.",
        "4.3. La presente cláusula no impone a LA EMPRESA la obligación de pagar el desarrollo original ni de adquirir el Software. Cualquier remuneración futura resultará únicamente de los acuerdos comerciales que las Partes celebren conforme a la cláusula sexta.",
      ],
    },
    {
      titulo: "CLÁUSULA QUINTA. VIGENCIA Y CONTINUIDAD DEL SERVICIO",
      parrafos: [
        "5.1. Este Acuerdo rige desde la fecha en que quede registrada la firma de ambas Partes.",
        "5.2. Este Acuerdo no concede un período de uso gratuito posterior a su firma. Desde esa fecha, la continuidad del Servicio queda sometida a las condiciones comerciales expresas que las Partes acuerden por escrito conforme a la cláusula sexta.",
        "5.3. Mientras no exista un acuerdo comercial vigente, EL TITULAR podrá dar por terminada la autorización de uso en cualquier momento, siguiendo el procedimiento de la cláusula novena, incluidos el preaviso y la entrega de los Datos de la Empresa. Hasta la fecha efectiva de terminación, LA EMPRESA podrá seguir usando el Software sin costo.",
      ],
    },
    {
      titulo: "CLÁUSULA SEXTA. ALTERNATIVAS COMERCIALES",
      parrafos: [
        "6.1. Alternativa A — Licencia comercial de uso. LA EMPRESA podrá continuar utilizando el Software mediante un contrato de licencia de uso, a cambio de una remuneración previamente acordada. Valor estimado por EL TITULAR: dos millones de pesos colombianos (COP $2.000.000) mensuales, más los impuestos a que haya lugar.",
        "6.2. Alternativa B — Adquisición no exclusiva del Software. LA EMPRESA podrá negociar la adquisición, con carácter no exclusivo, de una copia del Software con su código fuente y su documentación, junto con el derecho a usarla, mantenerla y adaptarla para su propia operación, por todo el tiempo que las Partes determinen expresamente y sin pago periódico de licencia. Valor estimado por EL TITULAR: ochenta millones de pesos colombianos (COP $80.000.000), más los impuestos a que haya lugar. Esta adquisición no comprende el derecho a comercializar, sublicenciar o ceder el Software a terceros, y no impide a EL TITULAR conservar la titularidad de sus derechos patrimoniales ni seguir usando, licenciando y desarrollando el Software para sí o para otros clientes, en los términos del numeral 3.6. Solo se entenderá realizada mediante contrato escrito e independiente, que precise los derechos concedidos, su alcance, su duración y territorio, y la entrega del código fuente y de la documentación. Una transferencia exclusiva de derechos patrimoniales requeriría un acuerdo distinto, expreso y por escrito.",
        "6.3. Los valores anteriores son una estimación de EL TITULAR, hecha con base en el alcance del Software, y sirven como punto de partida de la negociación. Al firmar este Acuerdo, LA EMPRESA declara conocerlos, pero no los acepta como precio ni queda obligada a pagarlos.",
        "6.4. Si las Partes no llegaren a un acuerdo sobre el valor y surgiere entre ellas una controversia judicial en la que deba establecerse el valor económico del Software, de su uso o de los perjuicios derivados de un uso no autorizado, dicho valor será el que determine el juez competente con base en las pruebas del proceso, en especial el dictamen de un perito, sin que las estimaciones de esta cláusula ni la de la consideración cuarta obliguen a ninguna de las Partes.",
        "6.5. Ninguna de las Partes queda obligada a celebrar los contratos de las alternativas A o B; ambas se obligan únicamente a negociar de buena fe. Cualquier licencia comercial, adquisición o transferencia de derechos deberá formalizarse en un acuerdo independiente y por escrito.",
      ],
    },
    {
      titulo: "CLÁUSULA SÉPTIMA. COMPROMISOS DE EL TITULAR DURANTE LA VIGENCIA",
      parrafos: [
        "7.1. Mantener el Servicio disponible con la diligencia razonable de un profesional del área, como obligación de medio y no de resultado. El Software se pone a disposición en el estado en que se encuentra, sin garantía de disponibilidad ininterrumpida ni de ausencia de errores.",
        "7.2. Conservar copias de respaldo periódicas de los Datos de la Empresa mientras preste el Servicio.",
        "7.3. No suspender ni cerrar el acceso al Software por fuera de las causales y del procedimiento de la cláusula novena, e informar siempre de manera expresa y veraz cualquier suspensión o cierre.",
        "7.4. Los costos de servicios de terceros necesarios para operar el Software (alojamiento, bases de datos, correo u otros) se asumirán así mientras no exista un acuerdo comercial: ______________ (por definir entre las Partes). A falta de definición, cada Parte seguirá asumiendo los que venía asumiendo.",
      ],
    },
    {
      titulo: "CLÁUSULA OCTAVA. COMPROMISOS DE LA EMPRESA",
      parrafos: [
        "8.1. Usar el Software únicamente para su operación interna y conforme a este Acuerdo, y responder por el uso que hagan sus Usuarios Autorizados.",
        "8.2. Custodiar las credenciales de acceso y avisar a EL TITULAR de cualquier uso no autorizado o incidente de seguridad que conozca.",
        "8.3. Garantizar que cuenta con las autorizaciones o fundamentos legales necesarios para tratar los datos personales que registra en el Software.",
        "8.4. Pagar oportunamente las sumas que se pacten en los acuerdos comerciales que llegue a celebrar con EL TITULAR.",
      ],
    },
    {
      titulo: "CLÁUSULA NOVENA. SUSPENSIÓN Y TERMINACIÓN DEL ACCESO",
      parrafos: [
        "9.1. Causales de terminación. La autorización de uso termina por: (a) mutuo acuerdo; (b) inexistencia de un acuerdo comercial vigente entre las Partes, en los términos de la cláusula quinta; (c) decisión de cualquiera de las Partes de no continuar la relación, comunicada con el preaviso del numeral 9.2; (d) incumplimiento grave de este Acuerdo que no sea subsanado dentro de los " + `${P.diasSubsanar} días hábiles siguientes al requerimiento escrito de la Parte cumplida; o (e) falta de pago de las sumas pactadas en un acuerdo comercial vigente, no subsanada en el mismo plazo.`,
        `9.2. Preaviso. La Parte que decida terminar lo comunicará a la otra por escrito, al correo de notificaciones de la cláusula decimoquinta, con una antelación no inferior a ${P.diasPreaviso} días calendario a la fecha efectiva de terminación, indicando la causal. LA EMPRESA podrá renunciar al preaviso que la favorece y pedir una terminación anticipada.`,
        "9.3. Continuidad durante el preaviso. Durante el preaviso el Servicio continuará prestándose con normalidad.",
        "9.4. Cierre del acceso. Llegada la fecha efectiva de terminación, EL TITULAR podrá cerrar el acceso al Software, siempre que haya entregado a LA EMPRESA la copia completa de sus datos prevista en la cláusula décima. Si para esa fecha la entrega no se ha completado por causa no atribuible a LA EMPRESA, el cierre se aplazará hasta que se complete. Después del cierre, LA EMPRESA no conservará acceso al Software; la información que necesite le será suministrada por EL TITULAR conforme a la cláusula décima.",
        "9.5. Suspensión inmediata y excepcional. EL TITULAR solo podrá suspender el acceso sin preaviso cuando sea estrictamente necesario para: (a) contener un incidente o riesgo grave de seguridad; (b) cumplir una orden de autoridad competente; o (c) impedir un uso manifiestamente ilícito del Software. La suspensión se limitará a lo indispensable, se informará a LA EMPRESA de inmediato con su causa y duración estimada, y no afectará su derecho a obtener los Datos de la Empresa.",
        "9.6. Independencia. Las circunstancias personales, familiares o de cualquier otra índole ajenas a este Acuerdo, de las Partes o de sus representantes, no constituyen causal de suspensión ni de terminación, ni modifican los plazos y procedimientos aquí previstos.",
        "9.7. En ningún caso la suspensión o la terminación implicarán la pérdida, el bloqueo o la retención de los Datos de la Empresa, ni condicionarán su entrega al pago de suma alguna.",
      ],
    },
    {
      titulo: "CLÁUSULA DÉCIMA. PROTECCIÓN, ENTREGA Y DEVOLUCIÓN DE DATOS",
      parrafos: [
        "10.1. Titularidad de la información. Los Datos de la Empresa pertenecen a LA EMPRESA. EL TITULAR no adquiere derecho alguno sobre ellos y solo podrá utilizarlos para prestar el Servicio.",
        "10.2. Datos personales. Respecto de los datos personales contenidos en el Software, LA EMPRESA actúa como responsable del tratamiento y EL TITULAR, en cuanto los aloja y administra técnicamente por cuenta de aquella, como encargado del tratamiento, en los términos de la Ley 1581 de 2012 y sus normas reglamentarias. EL TITULAR tratará los datos únicamente conforme a las instrucciones de LA EMPRESA y a su política de tratamiento, para la finalidad de prestar el Servicio.",
        "10.3. Seguridad. EL TITULAR adoptará medidas técnicas y organizativas razonables para evitar la adulteración, pérdida, consulta, uso o acceso no autorizado de los datos, limitará su propio acceso a lo necesario para operar y dar soporte al Software, y avisará a LA EMPRESA sin demora de cualquier incidente de seguridad que los afecte, para que esta cumpla sus deberes legales.",
        "10.4. Proveedores. LA EMPRESA conoce y autoriza que el Servicio opere sobre infraestructura de terceros proveedores de alojamiento, bases de datos y correo, algunos ubicados fuera de Colombia. EL TITULAR informará a LA EMPRESA cuáles son y cualquier cambio relevante.",
        `10.5. Entrega y exportación. En cualquier momento durante la vigencia, y en todo caso al terminar la autorización de uso, EL TITULAR entregará a LA EMPRESA, dentro de los ${P.diasPreaviso} días calendario siguientes a su solicitud o a la comunicación de terminación, y en todo caso antes del cierre del acceso, una copia completa de los Datos de la Empresa en formatos de uso común y legibles por otros sistemas (por ejemplo, CSV, JSON o SQL para los registros, y los archivos, fotografías y documentos en su formato original). La primera entrega completa asociada a la terminación no tendrá costo para LA EMPRESA.`,
        "10.6. Migración. Si LA EMPRESA requiere apoyo adicional para migrar a otro sistema, las Partes acordarán por escrito su alcance y remuneración. La falta de ese acuerdo no afecta la entrega del numeral anterior.",
        `10.7. Supresión. Dentro de los ${P.diasSupresion} días calendario siguientes a que LA EMPRESA confirme por escrito haber recibido sus datos a satisfacción, EL TITULAR suprimirá las copias que conserve, incluidas las de respaldo, y lo certificará por escrito, salvo aquellas que deba conservar por mandato legal o que LA EMPRESA le pida mantener. Mientras LA EMPRESA no confirme el recibo, EL TITULAR conservará una copia de respaldo y no la destruirá.`,
        "10.8. Las obligaciones de esta cláusula subsisten después de la terminación del Acuerdo, cualquiera sea su causa.",
      ],
    },
    {
      titulo: "CLÁUSULA DECIMOPRIMERA. CONFIDENCIALIDAD",
      parrafos: [
        "11.1. Cada Parte mantendrá en reserva la información no pública de la otra que conozca con ocasión de este Acuerdo. Para EL TITULAR, ello comprende los Datos de la Empresa y su información comercial, financiera, de clientes, de precios y de personal. Para LA EMPRESA, comprende el código fuente, la arquitectura, la documentación técnica y las credenciales de administración del Software.",
        "11.2. La información confidencial solo se usará para ejecutar este Acuerdo y no se revelará a terceros sin autorización escrita de la otra Parte, salvo a asesores sujetos a reserva o por orden de autoridad competente, caso en el cual se avisará a la otra Parte cuando la ley lo permita.",
        "11.3. No es confidencial la información que sea de dominio público sin culpa de quien la recibe, la que este ya conocía lícitamente o la que reciba lícitamente de un tercero.",
        `11.4. Esta obligación rige durante la vigencia del Acuerdo y por ${P.aniosConfidencialidad} años más. Respecto de los datos personales y de los secretos empresariales, se mantiene mientras conserven ese carácter.`,
      ],
    },
    {
      titulo: "CLÁUSULA DECIMOSEGUNDA. RESPONSABILIDAD",
      parrafos: [
        "Cada Parte responderá por los perjuicios que cause a la otra por el incumplimiento de este Acuerdo, conforme a la ley. Mientras la autorización de uso sea gratuita, EL TITULAR no responderá por lucro cesante ni por interrupciones o errores del Servicio, salvo que provengan de su dolo o culpa grave, o del incumplimiento de las cláusulas novena, décima o decimoprimera.",
      ],
    },
    {
      titulo: "CLÁUSULA DECIMOTERCERA. NATURALEZA DE LA RELACIÓN",
      parrafos: [
        "Este Acuerdo es de naturaleza comercial. No crea entre las Partes relación laboral, sociedad, agencia ni mandato, y ninguna de ellas podrá obligar a la otra frente a terceros.",
      ],
    },
    {
      titulo: "CLÁUSULA DECIMOCUARTA. ACUERDO ÍNTEGRO Y MODIFICACIONES",
      parrafos: [
        "Este Acuerdo recoge lo convenido por las Partes sobre el uso del Software y prevalece sobre entendimientos verbales anteriores en esa materia, sin perjuicio del numeral 3.7. Solo podrá modificarse por escrito aceptado por ambas Partes. Si alguna de sus estipulaciones resultare ineficaz, las demás conservarán su validez.",
      ],
    },
    {
      titulo: "CLÁUSULA DECIMOQUINTA. NOTIFICACIONES",
      parrafos: [
        `Las comunicaciones relativas a este Acuerdo se harán por escrito. A EL TITULAR, al correo electrónico ${o(d.titularCorreo)}. A LA EMPRESA, al correo electrónico que su representante legal registre al firmar este documento y a su dirección de domicilio. Cada Parte informará por escrito cualquier cambio.`,
      ],
    },
    {
      titulo: "CLÁUSULA DECIMOSEXTA. FIRMA ELECTRÓNICA",
      parrafos: [
        "16.1. Las Partes aceptan suscribir este Acuerdo por medios electrónicos, conforme a la Ley 527 de 1999 y al Decreto 2364 de 2012, y convienen como método de firma el siguiente: ingreso mediante un enlace personal enviado a cada firmante, digitación de su nombre y número de documento, firma trazada en la pantalla (con el dedo o con el ratón) o imagen de su firma manuscrita cargada por el propio firmante, y registro de la fecha y hora, la dirección IP, el dispositivo y la huella digital (SHA-256) del texto firmado. Las Partes reconocen este método como confiable y apropiado para los fines de este Acuerdo.",
        "16.2. Cada Parte recibirá una copia íntegra del Acuerdo con la constancia de las firmas.",
      ],
    },
    {
      titulo: "CLÁUSULA DECIMOSÉPTIMA. LEY APLICABLE Y SOLUCIÓN DE CONTROVERSIAS",
      parrafos: [
        "Este Acuerdo se rige por la ley colombiana. Las diferencias que surjan se resolverán, en primer término, por arreglo directo dentro de los treinta (30) días calendario siguientes a la comunicación escrita de una Parte a la otra. Si no hubiere arreglo, las Partes acudirán a un centro de conciliación legalmente autorizado del domicilio de LA EMPRESA. Agotada esa etapa, podrán acudir a los jueces competentes de la República de Colombia.",
      ],
    },
    {
      titulo: "ACEPTACIÓN",
      parrafos: [
        "En constancia de haber leído, comprendido y aceptado íntegramente el contenido de este Acuerdo, las Partes lo suscriben por medios electrónicos. La fecha de firma es la que registra la constancia electrónica de cada firmante.",
      ],
    },
  ];

  return {
    version: VERSION_ACUERDO,
    titulo: "ACUERDO DE AUTORIZACIÓN, LICENCIA Y CONDICIONES DE USO DE SOFTWARE DE GESTIÓN EMPRESARIAL",
    secciones,
  };
}

/** Lo que falta por llenar: mientras haya algo, no se puede firmar. */
export function faltantesDe(acuerdo: Acuerdo): boolean {
  return acuerdo.secciones.some((s) => s.parrafos.some((p) => p.includes(FALTA)));
}

/** El acuerdo como texto corrido: es lo que se firma y de lo que sale la huella. */
export function textoPlano(acuerdo: Acuerdo): string {
  return [
    acuerdo.titulo,
    ...acuerdo.secciones.map((s) => `${s.titulo}\n\n${s.parrafos.join("\n\n")}`),
  ].join("\n\n");
}

// Lo que cada firmante declara al firmar. Se guarda tal cual en su constancia.
export const DECLARACION_FIRMA =
  "Declaro que leí completo el Acuerdo de autorización, licencia y condiciones de uso de software de gestión empresarial, que lo entiendo y que lo acepto y firmo de manera libre y voluntaria.";
