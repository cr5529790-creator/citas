import { useEffect, useMemo, useState } from "react";
import { AnchorProvider, BN, Program, Idl } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import idl from "./idl/agenda_citas.json";

type Serv = { pk: PublicKey; id: number; nombre: string; precio: number; duracion: number; activo: boolean };
type Cita = { pk: PublicKey; id: number; servicio: PublicKey; cliente: string; inicio: number; estado: number };

const ESTADOS = ["Agendada", "Completada", "Cancelada"];
const u64 = (n: number) => new BN(n).toArrayLike(Buffer, "le", 8);
const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const pesos = (c: number) => "$" + (c / 100).toFixed(2);
const fecha = (t: number) => new Date(t * 1000).toLocaleString();
const aUnix = (v: string) => Math.floor(new Date(v).getTime() / 1000);

function msgError(e: any): string {
  if (e?.error?.errorMessage) return e.error.errorMessage;
  const m = String(e?.message ?? e);
  if (m.includes("User rejected")) return "Firma cancelada en la wallet";
  if (m.includes("ConstraintHasOne")) return "Esta wallet no es dueña del negocio";
  return m.slice(0, 160);
}

export default function App() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();

  const program = useMemo(() => {
    if (!wallet) return null;
    const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
    return new Program(idl as Idl, provider);
  }, [connection, wallet]);

  const [negocio, setNegocio] = useState<any>(null);
  const [servicios, setServicios] = useState<Serv[]>([]);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [estado, setEstado] = useState<{ tipo: "ok" | "error" | "info"; txt: string; sig?: string } | null>(null);
  const [cargando, setCargando] = useState(false);

  const [nomNegocio, setNomNegocio] = useState("");
  const [nomServ, setNomServ] = useState("");
  const [precio, setPrecio] = useState("");
  const [duracion, setDuracion] = useState("");
  const [servCita, setServCita] = useState("");
  const [cliente, setCliente] = useState("");
  const [inicio, setInicio] = useState("");
  const [nuevoInicio, setNuevoInicio] = useState<Record<string, string>>({});

  const negocioPda = useMemo(() => {
    if (!wallet || !program) return null;
    return PublicKey.findProgramAddressSync(
      [Buffer.from("negocio"), wallet.publicKey.toBuffer()], program.programId)[0];
  }, [wallet, program]);

  async function cargar() {
    if (!program || !negocioPda) return;
    const acc = program.account as any;
    const n = await acc.negocio.fetchNullable(negocioPda);
    setNegocio(n);
    if (!n) { setServicios([]); setCitas([]); return; }
    const filtro = [{ memcmp: { offset: 8, bytes: negocioPda.toBase58() } }];
    const ss = await acc.servicio.all(filtro);
    setServicios(ss.map((s: any) => ({
      pk: s.publicKey, id: s.account.id.toNumber(), nombre: s.account.nombre,
      precio: s.account.precio.toNumber(), duracion: s.account.duracionMin, activo: s.account.activo,
    })).sort((a: Serv, b: Serv) => a.id - b.id));
    const cs = await acc.cita.all(filtro);
    setCitas(cs.map((c: any) => ({
      pk: c.publicKey, id: c.account.id.toNumber(), servicio: c.account.servicio,
      cliente: c.account.cliente, inicio: c.account.inicio.toNumber(), estado: c.account.estado,
    })).sort((a: Cita, b: Cita) => a.inicio - b.inicio));
  }

  useEffect(() => { cargar().catch((e) => setEstado({ tipo: "error", txt: msgError(e) })); }, [program]);

  async function enviar(desc: string, fn: () => Promise<string>) {
    setCargando(true);
    setEstado({ tipo: "info", txt: `${desc}: esperando firma en la wallet...` });
    try {
      const sig = await fn();
      setEstado({ tipo: "info", txt: `${desc}: confirmando...` });
      await connection.confirmTransaction(sig, "confirmed");
      await cargar();
      setEstado({ tipo: "ok", txt: `${desc}: listo`, sig });
    } catch (e) {
      setEstado({ tipo: "error", txt: `${desc}: ${msgError(e)}` });
    } finally {
      setCargando(false);
    }
  }

  const m = () => program!.methods as any;
  const owner = () => wallet!.publicKey;
  const systemProgram = SystemProgram.programId;
  const pid = () => program!.programId;

  const crearNegocio = () => enviar("Crear negocio", () =>
    m().crearNegocio(nomNegocio).accountsPartial({ owner: owner(), negocio: negocioPda, systemProgram }).rpc());

  const agregarServicio = () => {
    const servicio = PublicKey.findProgramAddressSync(
      [Buffer.from("servicio"), negocioPda!.toBuffer(), u64(negocio.numServicios.toNumber())], pid())[0];
    return enviar("Agregar servicio", async () => {
      const sig = await m().agregarServicio(nomServ, new BN(Math.round(Number(precio || 0) * 100)), Number(duracion || 0))
        .accountsPartial({ owner: owner(), negocio: negocioPda, servicio, systemProgram }).rpc();
      setNomServ(""); setPrecio(""); setDuracion("");
      return sig;
    });
  };

  const cambiarServicio = (s: Serv) => enviar(s.activo ? `Desactivar ${s.nombre}` : `Activar ${s.nombre}`, () =>
    m().cambiarEstadoServicio(!s.activo).accountsPartial({ owner: owner(), negocio: negocioPda, servicio: s.pk }).rpc());

  const agendar = () => {
    const cita = PublicKey.findProgramAddressSync(
      [Buffer.from("cita"), negocioPda!.toBuffer(), u64(negocio.numCitas.toNumber())], pid())[0];
    return enviar("Agendar cita", async () => {
      const sig = await m().agendarCita(cliente, new BN(aUnix(inicio)))
        .accountsPartial({ owner: owner(), negocio: negocioPda, servicio: new PublicKey(servCita), cita, systemProgram }).rpc();
      setCliente(""); setInicio("");
      return sig;
    });
  };

  const ctxCita = (c: Cita) => ({ owner: owner(), negocio: negocioPda, cita: c.pk });

  // RETO: reagendar y cancelar con validacion de horario
  const reagendar = (c: Cita) => enviar(`Reagendar cita de ${c.cliente}`, () =>
    m().reagendarCita(new BN(aUnix(nuevoInicio[c.pk.toBase58()] || ""))).accountsPartial(ctxCita(c)).rpc());
  const cancelar = (c: Cita) => enviar(`Cancelar cita de ${c.cliente}`, () =>
    m().cancelarCita().accountsPartial(ctxCita(c)).rpc());
  const completar = (c: Cita) => enviar(`Completar cita de ${c.cliente}`, () =>
    m().completarCita().accountsPartial(ctxCita(c)).rpc());
  const eliminar = (c: Cita) => enviar(`Eliminar cita de ${c.cliente}`, () =>
    m().eliminarCita().accountsPartial(ctxCita(c)).rpc());

  const nombreServ = (pk: PublicKey) => servicios.find((s) => s.pk.equals(pk))?.nombre ?? "-";
  const activas = citas.filter((c) => c.estado === 0).length;

  return (
    <div className="contenedor">
      <header>
        <div>
          <h1>Agenda de Citas</h1>
          <span className="red">Solana Devnet</span>
        </div>
        <WalletMultiButton />
      </header>

      {estado && (
        <div className={`estado ${estado.tipo}`}>
          {estado.txt}
          {estado.sig && <> · <a href={explorer(estado.sig)} target="_blank">ver transacción</a></>}
        </div>
      )}

      {!wallet && <p className="vacio">Conecta tu wallet (en Devnet) para empezar.</p>}

      {wallet && !negocio && (
        <section className="tarjeta">
          <h2>Crear negocio</h2>
          <div className="fila">
            <input placeholder="Nombre del negocio" value={nomNegocio} onChange={(e) => setNomNegocio(e.target.value)} />
            <button disabled={cargando || !nomNegocio} onClick={crearNegocio}>Crear</button>
          </div>
        </section>
      )}

      {negocio && (
        <>
          <section className="resumen">
            <div><small>Negocio</small><b>{negocio.nombre}</b></div>
            <div><small>Servicios</small><b>{servicios.length}</b></div>
            <div><small>Citas activas</small><b>{activas}</b></div>
            <div><small>Citas totales</small><b>{citas.length}</b></div>
          </section>

          <div className="columnas">
            <section className="tarjeta">
              <h2>Servicios</h2>
              <div className="fila">
                <input placeholder="Nombre" value={nomServ} onChange={(e) => setNomServ(e.target.value)} />
                <input placeholder="Precio $" type="number" value={precio} onChange={(e) => setPrecio(e.target.value)} />
                <input placeholder="Minutos" type="number" value={duracion} onChange={(e) => setDuracion(e.target.value)} />
                <button disabled={cargando || !nomServ} onClick={agregarServicio}>Agregar</button>
              </div>
              {servicios.length === 0 && <p className="vacio">Sin servicios</p>}
              {servicios.map((s) => (
                <div className="item" key={s.pk.toBase58()}>
                  <div>
                    <b>{s.nombre}</b>
                    <small>{pesos(s.precio)} · {s.duracion} min · <span className={s.activo ? "aldia" : "sin"}>{s.activo ? "activo" : "inactivo"}</span></small>
                  </div>
                  <button className="sec" disabled={cargando} onClick={() => cambiarServicio(s)}>{s.activo ? "Desactivar" : "Activar"}</button>
                </div>
              ))}

              <h2 style={{ marginTop: 18 }}>Nueva cita</h2>
              <select value={servCita} onChange={(e) => setServCita(e.target.value)}>
                <option value="">Selecciona servicio</option>
                {servicios.filter((s) => s.activo).map((s) => <option key={s.pk.toBase58()} value={s.pk.toBase58()}>{s.nombre}</option>)}
              </select>
              <input placeholder="Nombre del cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} />
              <input type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              <button disabled={cargando || !servCita || !cliente || !inicio} onClick={agendar}>Agendar</button>
            </section>

            <section className="tarjeta">
              <h2>Citas</h2>
              {citas.length === 0 && <p className="vacio">Sin citas</p>}
              {citas.map((c) => {
                const k = c.pk.toBase58();
                return (
                  <div className="prod" key={k}>
                    <div className="prod-top">
                      <div>
                        <b>{c.cliente}</b>
                        <small>{nombreServ(c.servicio)} · {fecha(c.inicio)}</small>
                      </div>
                      <span className={c.estado === 0 ? "pend" : c.estado === 1 ? "aldia" : "sin"}>{ESTADOS[c.estado]}</span>
                    </div>
                    {c.estado === 0 ? (
                      <div className="fila">
                        <input type="datetime-local" value={nuevoInicio[k] ?? ""}
                          onChange={(e) => setNuevoInicio({ ...nuevoInicio, [k]: e.target.value })} />
                        <button className="reab" disabled={cargando || !nuevoInicio[k]} onClick={() => reagendar(c)}>Reagendar</button>
                        <button disabled={cargando} onClick={() => completar(c)}>Completar</button>
                        <button className="peligro" disabled={cargando} onClick={() => cancelar(c)}>Cancelar</button>
                      </div>
                    ) : (
                      <div className="fila">
                        <button className="sec" disabled={cargando} onClick={() => eliminar(c)}>Eliminar registro</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
