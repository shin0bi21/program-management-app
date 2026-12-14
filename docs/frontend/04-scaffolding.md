# Scaffolding

Use the matching preset when adding a frontend page or one of the components
below. Each preset creates implementation and colocated test outlines.

From the repository root, run `npm run scaffold:frontend -- --help` for syntax
and examples. Add `--dry-run` to preview the generated paths. The [page preset](../../scripts/scaffold/frontend/page/preset.ts) owns route and hook generation. The [component presets](../../scripts/scaffold/frontend/components) each own a component and its colocated test outlines.

## Presets

| Preset | Generated outlines |
|---|---|
| `page` | Route and `use<Domain>ReferenceData` hook (accepts an optional singular `[Domain]` prefix when the route name is plural) |
| `table` | Table and table-data hook |
| `modal` | Modal form and workflow hook |
| `calendar` | Calendar component with prompts for range loading |
| `dashboard` | `<Name>Dashboard` component |
