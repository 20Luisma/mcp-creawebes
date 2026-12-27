# .agents/AGENTS.md — mcp-creawebes

Consulta la guía principal en [AGENTS.md](../AGENTS.md) y la memoria persistente en [MEMORY.md](../MEMORY.md).

## Reglas operativas clave
- Mantener archivos `<= 450` líneas y `<= 75` ramas de decisión.
- Todo contenido público en español neutro estricto (cero voseo), inglés y catalán correcto.
- Flujo GitHub público: `Issue (#N) -> rama feat/<slug> o fix/<slug> -> PR (Closes #N) con CI verde -> squash merge a main`.
- Ejecutar `itv-calidad` (`run_itv`) antes de cualquier push a `main`, tag o deploy.
- Protocolo de Relevo Seguro (Handoff): leer `MEMORY.md`, `AGENTS.md` y `git status`/`git log -5`/`git diff` antes de editar; prohibido rollbacks destructivos sin permiso explícito.
