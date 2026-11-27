import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { AgendaCitas } from "../target/types/agenda_citas";
import { assert } from "chai";

describe("agenda_citas", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.AgendaCitas as Program<AgendaCitas>;
  const owner = provider.wallet.publicKey;
  const pid = program.programId;
  const systemProgram = anchor.web3.SystemProgram.programId;

  const u64 = (n: number) => new BN(n).toArrayLike(Buffer, "le", 8);
  const [negocio] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("negocio"), owner.toBuffer()], pid);
  const servPda = (id: number) => anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("servicio"), negocio.toBuffer(), u64(id)], pid)[0];
  const citaPda = (id: number) => anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("cita"), negocio.toBuffer(), u64(id)], pid)[0];

  const ahora = () => Math.floor(Date.now() / 1000);
  const HORA = 3600;

  async function falla(p: Promise<any>): Promise<string> {
    try { await p; } catch (e: any) { return e.error?.errorCode?.code ?? e.message; }
    assert.fail("La transaccion debio fallar");
  }

  const agendar = (serv: number, cita: number, cliente: string, inicio: number) =>
    program.methods.agendarCita(cliente, new BN(inicio))
      .accountsPartial({ owner, negocio, servicio: servPda(serv), cita: citaPda(cita), systemProgram })
      .rpc();

  const modificar = (cita: number) => ({ owner, negocio, cita: citaPda(cita) });

  it("crea el negocio", async () => {
    await program.methods.crearNegocio("Estetica Bella")
      .accountsPartial({ owner, negocio, systemProgram }).rpc();
    const n = await program.account.negocio.fetch(negocio);
    assert.equal(n.nombre, "Estetica Bella");
  });

  it("agrega un servicio", async () => {
    await program.methods.agregarServicio("Corte de cabello", new BN(15000), 45)
      .accountsPartial({ owner, negocio, servicio: servPda(0), systemProgram }).rpc();
    const s = await program.account.servicio.fetch(servPda(0));
    assert.equal(s.duracionMin, 45);
    assert.isTrue(s.activo);
  });

  it("rechaza un servicio con duracion invalida", async () => {
    const code = await falla(program.methods.agregarServicio("Express", new BN(5000), 5)
      .accountsPartial({ owner, negocio, servicio: servPda(1), systemProgram }).rpc());
    assert.equal(code, "DuracionInvalida");
  });

  it("agenda una cita en el futuro", async () => {
    await agendar(0, 0, "Maria", ahora() + 24 * HORA);
    const c = await program.account.cita.fetch(citaPda(0));
    assert.equal(c.cliente, "Maria");
    assert.equal(c.estado, 0);
  });

  it("rechaza agendar en el pasado", async () => {
    assert.equal(await falla(agendar(0, 1, "Ana", ahora() - HORA)), "FechaEnPasado");
  });

  it("RETO: reagenda una cita con anticipacion", async () => {
    const nuevo = ahora() + 48 * HORA;
    await program.methods.reagendarCita(new BN(nuevo)).accountsPartial(modificar(0)).rpc();
    const c = await program.account.cita.fetch(citaPda(0));
    assert.equal(c.inicio.toNumber(), nuevo);
  });

  it("RETO: rechaza reagendar al mismo horario", async () => {
    const c = await program.account.cita.fetch(citaPda(0));
    const code = await falla(program.methods.reagendarCita(c.inicio).accountsPartial(modificar(0)).rpc());
    assert.equal(code, "MismoHorario");
  });

  it("RETO: rechaza cancelar con menos de 1 hora de anticipacion", async () => {
    await agendar(0, 1, "Luisa", ahora() + 20 * 60); // en 20 minutos
    assert.equal(await falla(program.methods.cancelarCita().accountsPartial(modificar(1)).rpc()), "SinAnticipacion");
  });

  it("RETO: cancela con anticipacion suficiente", async () => {
    await program.methods.cancelarCita().accountsPartial(modificar(0)).rpc();
    const c = await program.account.cita.fetch(citaPda(0));
    assert.equal(c.estado, 2);
  });

  it("no permite agendar en un servicio desactivado", async () => {
    await program.methods.cambiarEstadoServicio(false)
      .accountsPartial({ owner, negocio, servicio: servPda(0) }).rpc();
    assert.equal(await falla(agendar(0, 2, "Pedro", ahora() + 24 * HORA)), "ServicioInactivo");
    await program.methods.cambiarEstadoServicio(true)
      .accountsPartial({ owner, negocio, servicio: servPda(0) }).rpc();
  });

  it("otra wallet no puede cancelar citas del negocio", async () => {
    const intruso = anchor.web3.Keypair.generate();
    const code = await falla(program.methods.cancelarCita()
      .accountsPartial({ owner: intruso.publicKey, negocio, cita: citaPda(1) })
      .signers([intruso]).rpc());
    assert.equal(code, "ConstraintHasOne");
  });

  it("no permite eliminar una cita que sigue agendada", async () => {
    const code = await falla(program.methods.eliminarCita()
      .accountsPartial({ owner, negocio, cita: citaPda(1) }).rpc());
    assert.equal(code, "CitaActiva");
  });

  it("completa una cita y luego la elimina", async () => {
    await program.methods.completarCita().accountsPartial(modificar(1)).rpc();
    await program.methods.eliminarCita().accountsPartial({ owner, negocio, cita: citaPda(1) }).rpc();
    assert.isNull(await provider.connection.getAccountInfo(citaPda(1)));
  });
});
