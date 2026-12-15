import type { NavItem } from "@/components/app-shell";
import type { SubNavGroup } from "@/components/sub-nav";

/**
 * Menús de la app, en un solo lugar.
 *
 * Tres roles: la central, el político (que edita o solo mira) y el encuestador.
 * Cada entrada del menú junta pantallas que van juntas; adentro, una fila de
 * pestañas (SubNav) lleva de una a otra.
 */

const CONTEXTO_PATHS = ["/cliente/electoral", "/cliente/economia", "/cliente/redes", "/cliente/dirigentes"];

/** Central: 7 entradas. */
export const NAV_CENTRAL: NavItem[] = [
  { href: "/admin", label: "Inicio", icon: "dashboard", exact: true },
  { href: "/admin/politicos", label: "Políticos", icon: "politicos", match: ["/admin/organizaciones", "/admin/usuarios"] },
  { href: "/admin/encuestas", label: "Encuestas", icon: "surveys", match: ["/admin/resultados", "/admin/proyectos", "/cliente/encuestas"] },
  { href: "/admin/encuestadores", label: "Encuestadores", icon: "field" },
  { href: "/cliente/informes", label: "Informes", icon: "ai" },
  { href: "/cliente/electoral", label: "Contexto", icon: "electoral", match: CONTEXTO_PATHS },
  { href: "/admin/facturacion", label: "Administración", icon: "billing", match: ["/admin/contabilidad"] },
];

/** Político que edita: 5 entradas. */
export const NAV_POLITICO: NavItem[] = [
  { href: "/cliente", label: "Inicio", icon: "dashboard", exact: true },
  { href: "/cliente/encuestas", label: "Encuestas", icon: "surveys", match: ["/cliente/proyectos"] },
  { href: "/cliente/informes", label: "Informes", icon: "ai" },
  { href: "/cliente/electoral", label: "Contexto", icon: "electoral", match: CONTEXTO_PATHS },
  { href: "/cliente/equipo", label: "Equipo", icon: "users" },
];

/** Político que solo mira: lo mismo sin Equipo. */
export const NAV_POLITICO_LECTURA: NavItem[] = NAV_POLITICO.filter((item) => item.href !== "/cliente/equipo");

const CONTEXTO: SubNavGroup = {
  label: "Contexto",
  items: [
    { href: "/cliente/electoral", label: "Electoral" },
    { href: "/cliente/economia", label: "Economía" },
    { href: "/cliente/redes", label: "Radar de conversación" },
    { href: "/cliente/dirigentes", label: "Imagen de dirigentes" },
  ],
};

/** Pestañas dentro de cada entrada del menú de la central. */
export const SUBNAV_CENTRAL: SubNavGroup[] = [
  {
    label: "Políticos",
    items: [
      { href: "/admin/politicos", label: "Políticos" },
      { href: "/admin/organizaciones", label: "Espacios" },
      { href: "/admin/usuarios", label: "Usuarios" },
    ],
  },
  {
    label: "Encuestas",
    items: [
      { href: "/admin/encuestas", label: "Encuestas" },
      { href: "/admin/resultados", label: "Resultados" },
      { href: "/admin/proyectos", label: "Líneas de trabajo" },
    ],
  },
  CONTEXTO,
  {
    label: "Administración",
    items: [
      { href: "/admin/facturacion", label: "Facturación" },
      { href: "/admin/contabilidad", label: "Contabilidad" },
    ],
  },
];

/** Pestañas dentro del panel del político. */
export const SUBNAV_POLITICO: SubNavGroup[] = [CONTEXTO];

export const SUBNAV_POLITICO_EDITA: SubNavGroup[] = [
  {
    label: "Encuestas",
    items: [
      { href: "/cliente/encuestas", label: "Encuestas" },
      { href: "/cliente/proyectos", label: "Líneas de trabajo" },
    ],
  },
  CONTEXTO,
];
