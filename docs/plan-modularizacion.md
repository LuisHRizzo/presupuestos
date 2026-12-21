# Plan de Modularizacion del Repositorio

## Objetivo

Reducir los 25 archivos que superan las 400 lineas por debajo del umbral recomendado, manteniendo comportamiento identico, contratos HTTP estables y compatibilidad de imports mediante barrels.

## Estado inicial verificado

- `npm run typecheck`: 0 errores.
- `npm test` (`vitest run`): 5/5 tests aprobados (`tests/pricing.test.mjs`).
- `npm run ai:quality:changed`: 0 errores, 6 warnings preexistentes.
- Archivos > 400 lineas detectados: 25 (18 en `src/`, 7 en `backend/`).

## Decisiones y restricciones

1. Refactor puro: no cambiar contratos de API, rutas ni comportamiento funcional.
2. Conservar compatibilidad de imports usando barrels (`dolibarrService.js`, `projectController.js`, `src/types/index.ts`).
3. Ningun archivo nuevo o refactorizado debe superar las 400 lineas.
4. Al cerrar cada etapa: verificar conteo de lineas, `node --check`, `npm test` y `npm run ai:quality:changed`.

## Etapas

1. Etapa 1.1 — `backend/services/dolibarrService.js` (1.185 lineas) => `backend/services/dolibarr/{client,thirdparties,commercial,catalogAndBilling}.js` + barrel.
2. Etapa 1.2 — `backend/controllers/projectController.js` (1.556 lineas) => `backend/lib/projectHelpers.js`, `backend/lib/projectCreationHelper.js` + `backend/controllers/{projectController,projectTaskController,projectPhaseController,projectMaterialController,projectGovernanceController}.js` + barrel.
3. Etapa 1.3 — Extraer validadores Zod y helpers puros de `quoteController.js` (1.094), `opportunityController.js` (908), `financeController.js` (882), `importController.js` (642) y `commissionController.js` (604) hacia `backend/validators/` y `backend/lib/`.
4. Etapa 2 — `src/types/index.ts` (954 lineas) => `src/types/{auth,catalog,crm,quotes,projects,finance,commissions}.ts` + barrel `src/types/index.ts`.
5. Etapa 3 — Paginas grandes > 1.100 lineas (`PipelinePage.tsx`, `ProjectsPage.tsx`, `QuoteEditorPage.tsx`, `ProjectFinanceTab.tsx`, `ProjectDetailPage.tsx`, `SettingsPage.tsx`).
6. Etapa 4 — Paginas y componentes medianos de 430 a 850 lineas (`ProjectGanttTab.tsx`, `HomePage.tsx`, `ExcelPasteModal.tsx`, `PublicQuotePage.tsx`, `ProjectCommissionsTab.tsx`, `AuditPage.tsx`, `ServicesKitsPage.tsx`, `ClientsPage.tsx` y los 3 wizards).

## Punto actual

Completadas **Etapa 1** (`backend/`), **Etapa 2** (`src/types/*`), **Etapa 3** (`SettingsPage`, `ProjectDetailPage`, `ProjectFinanceTab`, `QuoteEditorPage`, `ProjectsPage`, `PipelinePage`) y **Etapa 4.1 a 4.6** (`ProjectGanttTab`, `HomePage`, `ExcelPasteModal`, `PublicQuotePage`, `ProjectCommissionsTab`, `AuditPage`, `FinanceEntryWizardModal`, `ClientsPage`, `ServicesKitsPage`, `NewDealWizardModal`, `backend/server.js` y `LaunchProjectWizardModal`). **Plan de modularización 100% completado**: `0` archivos por encima de 400 líneas en `src/` y `backend/`.
