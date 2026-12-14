import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { DEMO_COOKIE, isDemoMode } from "@/lib/demo/mode";

// `/e` es la encuesta web y `/widget.js` el script embebible: los usa gente sin cuenta.
// `/descargar` explica cómo instalar la app y `/offline` la guarda el service worker sin sesión.
const PUBLIC_PATHS = ["/", "/login", "/auth", "/acceso-denegado", "/e", "/widget.js", "/descargar", "/offline"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Mismas reglas de corte que en modo normal, pero mirando la cookie de demo. */
function guard(request: NextRequest, signedIn: boolean) {
  const { pathname } = request.nextUrl;

  if (!signedIn && !isPublic(pathname)) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.searchParams.set("next", pathname);
    return NextResponse.redirect(redirect);
  }

  if (signedIn && pathname === "/login") {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/inicio";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }

  return null;
}

/**
 * Refresca la sesion de Supabase en cada request y corta el paso a las areas
 * privadas. La autorizacion fina por rol la hace cada layout contra la base.
 */
export default async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  // En demo no hay sesion que refrescar: la identidad es una cookie con el id
  // del perfil elegido, pero el corte de rutas privadas sigue siendo el mismo.
  if (isDemoMode()) {
    return guard(request, Boolean(request.cookies.get(DEMO_COOKIE)?.value)) ?? response;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Sin credenciales configuradas no hay sesion que refrescar: dejamos pasar
  // para que la app pueda mostrar su pantalla de configuracion.
  if (!url || !anon) return response;

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // getClaims refresca la sesión si venció y verifica la firma del token con las
  // claves públicas del proyecto (cacheadas), sin ir a Supabase Auth en cada
  // pedido como getUser. Con claves simétricas (HS256) cae solo a getUser.
  const { data } = await supabase.auth.getClaims();

  return guard(request, Boolean(data?.claims?.sub)) ?? response;
}

/**
 * El proxy no corre sobre archivos estáticos ni sobre los archivos de metadata
 * (robots, sitemap, manifest, imágenes de vista previa): los pide gente y
 * buscadores sin sesión, y redirigirlos al login los rompe. Además se ahorra el
 * viaje a Supabase Auth en cada uno.
 */
export const config = {
  // Literal a propósito: Next analiza el matcher en el build y no admite valores calculados.
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|sw\\.js$|(?:robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|opengraph-image|twitter-image|apple-icon)$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
