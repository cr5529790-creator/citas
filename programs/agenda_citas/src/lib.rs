use anchor_lang::prelude::*;

declare_id!("Eab5t58yj1BqgSUj4dGC7Ha4dYzEHd4huQHysSkNmSPZ");

// Una cita solo se puede cancelar o reagendar con al menos 1 hora de anticipacion
pub const ANTICIPACION_MIN: i64 = 60 * 60;

pub const AGENDADA: u8 = 0;
pub const COMPLETADA: u8 = 1;
pub const CANCELADA: u8 = 2;

#[program]
pub mod agenda_citas {
    use super::*;

    // ---------- Negocio ----------
    pub fn crear_negocio(ctx: Context<CrearNegocio>, nombre: String) -> Result<()> {
        require!(nombre.len() > 0 && nombre.len() <= 32, ErrorAgenda::NombreInvalido);
        let n = &mut ctx.accounts.negocio;
        n.owner = ctx.accounts.owner.key();
        n.nombre = nombre;
        n.num_servicios = 0;
        n.num_citas = 0;
        n.bump = ctx.bumps.negocio;
        Ok(())
    }

    // ---------- Servicios ----------
    pub fn agregar_servicio(ctx: Context<AgregarServicio>, nombre: String, precio: u64, duracion_min: u16) -> Result<()> {
        require!(nombre.len() > 0 && nombre.len() <= 32, ErrorAgenda::NombreInvalido);
        require!(precio > 0, ErrorAgenda::PrecioInvalido);
        require!(duracion_min >= 10 && duracion_min <= 480, ErrorAgenda::DuracionInvalida);
        let n = &mut ctx.accounts.negocio;
        let s = &mut ctx.accounts.servicio;
        s.negocio = n.key();
        s.id = n.num_servicios;
        s.nombre = nombre;
        s.precio = precio;
        s.duracion_min = duracion_min;
        s.activo = true;
        s.bump = ctx.bumps.servicio;
        n.num_servicios += 1;
        Ok(())
    }

    pub fn cambiar_estado_servicio(ctx: Context<ModificarServicio>, activo: bool) -> Result<()> {
        ctx.accounts.servicio.activo = activo;
        Ok(())
    }

    // ---------- Citas ----------
    pub fn agendar_cita(ctx: Context<AgendarCita>, cliente: String, inicio: i64) -> Result<()> {
        require!(cliente.len() > 0 && cliente.len() <= 32, ErrorAgenda::NombreInvalido);
        require!(ctx.accounts.servicio.activo, ErrorAgenda::ServicioInactivo);
        let ahora = Clock::get()?.unix_timestamp;
        require!(inicio > ahora, ErrorAgenda::FechaEnPasado);

        let n = &mut ctx.accounts.negocio;
        let c = &mut ctx.accounts.cita;
        c.negocio = n.key();
        c.servicio = ctx.accounts.servicio.key();
        c.id = n.num_citas;
        c.cliente = cliente;
        c.inicio = inicio;
        c.estado = AGENDADA;
        c.bump = ctx.bumps.cita;
        n.num_citas += 1;
        Ok(())
    }

    pub fn completar_cita(ctx: Context<ModificarCita>) -> Result<()> {
        let c = &mut ctx.accounts.cita;
        require!(c.estado == AGENDADA, ErrorAgenda::CitaNoActiva);
        c.estado = COMPLETADA;
        Ok(())
    }

    // RETO: reagendar con validacion de horario
    pub fn reagendar_cita(ctx: Context<ModificarCita>, nuevo_inicio: i64) -> Result<()> {
        let ahora = Clock::get()?.unix_timestamp;
        let c = &mut ctx.accounts.cita;
        require!(c.estado == AGENDADA, ErrorAgenda::CitaNoActiva);
        require!(c.inicio - ahora >= ANTICIPACION_MIN, ErrorAgenda::SinAnticipacion);
        require!(nuevo_inicio > ahora, ErrorAgenda::FechaEnPasado);
        require!(nuevo_inicio != c.inicio, ErrorAgenda::MismoHorario);
        let anterior = c.inicio;
        c.inicio = nuevo_inicio;
        emit!(CitaReagendada { cita: c.key(), anterior, nuevo: nuevo_inicio });
        Ok(())
    }

    // RETO: cancelar con al menos 1 hora de anticipacion
    pub fn cancelar_cita(ctx: Context<ModificarCita>) -> Result<()> {
        let ahora = Clock::get()?.unix_timestamp;
        let c = &mut ctx.accounts.cita;
        require!(c.estado == AGENDADA, ErrorAgenda::CitaNoActiva);
        require!(c.inicio - ahora >= ANTICIPACION_MIN, ErrorAgenda::SinAnticipacion);
        c.estado = CANCELADA;
        Ok(())
    }

    // Baja condicionada: solo citas que ya no estan activas
    pub fn eliminar_cita(ctx: Context<EliminarCita>) -> Result<()> {
        require!(ctx.accounts.cita.estado != AGENDADA, ErrorAgenda::CitaActiva);
        Ok(()) // se cierra con `close = owner`
    }
}

// ================= Cuentas =================

#[account]
#[derive(InitSpace)]
pub struct Negocio {
    pub owner: Pubkey,
    #[max_len(32)]
    pub nombre: String,
    pub num_servicios: u64,
    pub num_citas: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Servicio {
    pub negocio: Pubkey,
    pub id: u64,
    #[max_len(32)]
    pub nombre: String,
    pub precio: u64, // centavos
    pub duracion_min: u16,
    pub activo: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Cita {
    pub negocio: Pubkey,
    pub servicio: Pubkey,
    pub id: u64,
    #[max_len(32)]
    pub cliente: String,
    pub inicio: i64, // unix timestamp
    pub estado: u8,  // 0 agendada, 1 completada, 2 cancelada
    pub bump: u8,
}

#[event]
pub struct CitaReagendada {
    pub cita: Pubkey,
    pub anterior: i64,
    pub nuevo: i64,
}

// ================= Contextos =================

#[derive(Accounts)]
pub struct CrearNegocio<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        init, payer = owner, space = 8 + Negocio::INIT_SPACE,
        seeds = [b"negocio", owner.key().as_ref()], bump
    )]
    pub negocio: Account<'info, Negocio>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AgregarServicio<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner, seeds = [b"negocio", owner.key().as_ref()], bump = negocio.bump)]
    pub negocio: Account<'info, Negocio>,
    #[account(
        init, payer = owner, space = 8 + Servicio::INIT_SPACE,
        seeds = [b"servicio", negocio.key().as_ref(), &negocio.num_servicios.to_le_bytes()], bump
    )]
    pub servicio: Account<'info, Servicio>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ModificarServicio<'info> {
    pub owner: Signer<'info>,
    #[account(has_one = owner)]
    pub negocio: Account<'info, Negocio>,
    #[account(mut, has_one = negocio)]
    pub servicio: Account<'info, Servicio>,
}

#[derive(Accounts)]
pub struct AgendarCita<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner)]
    pub negocio: Account<'info, Negocio>,
    #[account(has_one = negocio)]
    pub servicio: Account<'info, Servicio>,
    #[account(
        init, payer = owner, space = 8 + Cita::INIT_SPACE,
        seeds = [b"cita", negocio.key().as_ref(), &negocio.num_citas.to_le_bytes()], bump
    )]
    pub cita: Account<'info, Cita>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ModificarCita<'info> {
    pub owner: Signer<'info>,
    #[account(has_one = owner)]
    pub negocio: Account<'info, Negocio>,
    #[account(mut, has_one = negocio)]
    pub cita: Account<'info, Cita>,
}

#[derive(Accounts)]
pub struct EliminarCita<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(has_one = owner)]
    pub negocio: Account<'info, Negocio>,
    #[account(mut, has_one = negocio, close = owner)]
    pub cita: Account<'info, Cita>,
}

// ================= Errores =================

#[error_code]
pub enum ErrorAgenda {
    #[msg("El nombre debe tener entre 1 y 32 caracteres")]
    NombreInvalido,
    #[msg("El precio debe ser mayor a cero")]
    PrecioInvalido,
    #[msg("La duracion debe estar entre 10 y 480 minutos")]
    DuracionInvalida,
    #[msg("El servicio no esta activo")]
    ServicioInactivo,
    #[msg("La fecha de la cita ya paso")]
    FechaEnPasado,
    #[msg("La cita no esta activa")]
    CitaNoActiva,
    #[msg("Se necesita al menos 1 hora de anticipacion para cancelar o reagendar")]
    SinAnticipacion,
    #[msg("El nuevo horario es igual al actual")]
    MismoHorario,
    #[msg("No se puede eliminar una cita que sigue agendada")]
    CitaActiva,
}
