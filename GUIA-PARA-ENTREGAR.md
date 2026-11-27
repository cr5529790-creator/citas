# Guía para terminar y entregar (léela antes de subir)

Este archivo es solo para ti. Bórralo antes de subir el repositorio a GitHub.

## 1. Entiende tu proyecto (15 minutos)
Abre `programs/agenda_citas/src/lib.rs` y ubica:
- **Cuentas:** `Negocio`, `Servicio`, `Cita` (al final del archivo).
- **PDAs:** los `seeds` en cada `#[derive(Accounts)]`. Una PDA es una dirección que el programa
  calcula con esas "semillas"; por eso cada negocio, servicio y cita tiene su propia cuenta.
- **Permisos:** `has_one = owner` hace que solo la wallet dueña pueda modificar.
- **Tu reto:** `reagendar_cita` y `cancelar_cita`. Revisan que falte al menos 1 hora
  (`ANTICIPACION_MIN`) y que la nueva fecha sea futura y distinta.
- **Baja condicionada:** `eliminar_cita` solo deja borrar citas que ya no están agendadas.

Preguntas que te pueden hacer:
1. ¿Qué es una PDA y qué seeds usaste?
2. ¿Cómo evitas que otra wallet cancele tus citas? (has_one = owner)
3. ¿Qué pasa con la renta al eliminar una cita? (se devuelve a la dueña con close = owner)
4. ¿Qué validación agregaste en el reto y dónde está?

## 2. Despliega en Devnet con TU wallet
1. Entra a https://beta.solpg.io → crea proyecto Anchor llamado `agenda_citas`.
2. Borra todo el `lib.rs` y pega el contenido de `programs/agenda_citas/src/lib.rs`.
3. Abajo a la izquierda conecta la Playground Wallet (guarda el keypair).
4. Pide SOL de Devnet para esa wallet en https://faucet.solana.com (con tu GitHub).
5. Build → Deploy. Copia el **Program ID** que aparece en "Program ID".

## 3. Pon tu Program ID en el proyecto
Reemplaza `Eab5t58yj1BqgSUj4dGC7Ha4dYzEHd4huQHysSkNmSPZ` por tu Program ID en:
- `programs/agenda_citas/src/lib.rs` (declare_id!)
- `Anchor.toml` (las dos líneas)
- `app/src/idl/agenda_citas.json` (campo "address", línea 2)

## 4. Prueba y toma evidencias
- En VS Code: Terminal → `cd app` → `npm install` → `npm run dev` → abre http://localhost:5173.
- Conecta Phantom (en Devnet, con SOL de prueba), crea el negocio, un servicio y una cita.
- Agenda una cita para dentro de 20 minutos e intenta cancelarla: captura del error.
- Reagenda otra cita: copia el enlace "ver transacción" (es tu transacción verificable).
- Guarda capturas en `docs/evidencias/`.

## 5. Completa el README
Llena los campos entre corchetes: tu nombre, tu correo de registro, Program ID y el enlace de la
transacción.

## 6. Sube y entrega
- Crea el repo público en tu GitHub y sube todo (con VS Code: Source Control → Publish to GitHub).
- Llena el formulario de Airtable con tu nombre, tu correo, el link del repo y tu Program ID.
- La fecha inicial ya pasó: escríbele al Mtro. Miguel Ángel Méndez (miguel.mendez150@edugem.gob.mx).
