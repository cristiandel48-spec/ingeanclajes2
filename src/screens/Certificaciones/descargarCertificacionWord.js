// Baja la certificacion en Word. La usan Certificaciones (barra y lista) y el
// detalle que se abre desde Vencimientos. La libreria de Word se trae solo al
// pedirla.
import { getFirmaImg } from "../../lib/firmaEmpresa";
import { downloadGeneratedFile } from "../../lib/download";

export async function descargarCertificacionWord(cert, { empresaConfig, clientes = [], obras = [] } = {}) {
  const { generarCertificacionWord } = await import("../../lib/word/certificacionWord");
  const { blob, nombre } = await generarCertificacionWord(cert, {
    empresaConfig,
    firmaImg: getFirmaImg(empresaConfig),
    clientes,
    obras,
  });
  downloadGeneratedFile(new File([blob], nombre, { type: blob.type }));
}
