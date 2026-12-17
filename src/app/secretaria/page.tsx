'use client';

import React, { useState, useEffect } from 'react';
import { Lock, LogOut, ArrowRight, FolderOpen, Home, ShieldCheck } from 'lucide-react';
import ModuloSecretaria from '@/components/ModuloSecretaria';
import {
  SECRETARIA_DESKS,
  SecretariaDeskId,
  TAHOMA_FONT_FAMILY,
} from '@/lib/secretariaTypes';

const AUTH_STORAGE_KEY = 'auth_token_secretaria_v2';
const SUPERVISOR_DESK_KEY = 'auth_secretaria_supervisor_desk';

function resolvePinSession(
  pin: string
): { deskId: SecretariaDeskId; isSupervisor: boolean } | null {
  const clean = pin.trim();
  if (clean === '1010') {
    return { deskId: 'SECRETARIA_1010', isSupervisor: false };
  }
  if (clean === '1515') {
    return { deskId: 'SECRETARIA_1515', isSupervisor: false };
  }
  if (clean === '7526197') {
    return { deskId: 'SECRETARIA_1010', isSupervisor: true };
  }
  return null;
}

export default function SecretariaPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [activeDeskId, setActiveDeskId] = useState<SecretariaDeskId>('SECRETARIA_1010');
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [homeSignal, setHomeSignal] = useState(0);

  useEffect(() => {
    try {
      const savedToken = localStorage.getItem(AUTH_STORAGE_KEY);
      const session = savedToken ? resolvePinSession(savedToken) : null;
      if (session) {
        setIsSupervisor(session.isSupervisor);
        if (session.isSupervisor) {
          const savedDesk = localStorage.getItem(SUPERVISOR_DESK_KEY);
          setActiveDeskId(
            savedDesk === 'SECRETARIA_1515' ? 'SECRETARIA_1515' : 'SECRETARIA_1010'
          );
        } else {
          setActiveDeskId(session.deskId);
        }
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
      }
    } catch {
      setIsAuthenticated(false);
    }
  }, []);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const trimmed = pinInput.trim();
    const session = resolvePinSession(trimmed);
    if (session) {
      localStorage.setItem(AUTH_STORAGE_KEY, trimmed);
      setIsSupervisor(session.isSupervisor);
      setActiveDeskId(session.deskId);
      setIsAuthenticated(true);
      setPinInput('');
    } else {
      setLoginError('PIN incorrecto. Ingrese su clave personal asignada.');
    }
  };

  const handleSupervisorSwitchDesk = (nextDesk: SecretariaDeskId) => {
    setActiveDeskId(nextDesk);
    try {
      localStorage.setItem(SUPERVISOR_DESK_KEY, nextDesk);
    } catch {
      // Ignorar errores de almacenamiento local
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setIsSupervisor(false);
    setIsAuthenticated(false);
  };

  if (isAuthenticated === null) {
    return (
      <div
        className="min-h-screen bg-[#001e47] flex items-center justify-center"
        style={{ fontFamily: TAHOMA_FONT_FAMILY }}
      >
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-amber-400 border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div
        className="min-h-screen relative flex flex-col justify-center items-center p-4 sm:p-6 text-slate-100 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: 'url(/banner_subestacion.png)',
          fontFamily: TAHOMA_FONT_FAMILY,
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-tr from-[#001e47]/95 via-[#002f6c]/90 to-slate-950/95 backdrop-blur-[2px]" />

        <div className="relative max-w-md w-full bg-slate-900/90 border border-blue-400/30 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl space-y-6">
          <div className="text-center space-y-3">
            <div className="inline-block bg-white/95 p-2.5 rounded-2xl shadow-lg border border-white/60">
              <img
                src="/logo_ende_deoruro.png"
                alt="ENDE DEORURO"
                className="h-12 w-auto object-contain"
              />
            </div>

            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2.5 py-0.5 rounded-full border border-amber-400/40 inline-block">
                ENDE DEORURO · SECRETARÍA Y ARCHIVO DIGITAL
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-white mt-1.5">
                Correspondencia y Archivos
              </h1>
              <p className="text-xs text-slate-300 mt-1">
                Ingrese su clave para registrar y consultar archivos
              </p>
            </div>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase text-slate-300">
                Clave de Acceso (PIN):
              </label>
              <div className="relative">
                <Lock className="w-5 h-5 text-amber-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  maxLength={12}
                  required
                  autoFocus
                  placeholder="Ingrese su PIN personal..."
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setLoginError('');
                  }}
                  className="w-full bg-slate-950/80 border-2 border-slate-700 focus:border-amber-400 rounded-2xl pl-12 pr-4 py-3.5 text-center text-lg font-bold tracking-widest text-white focus:outline-none transition shadow-inner placeholder:text-slate-500"
                />
              </div>
            </div>

            {loginError && (
              <div className="p-3 bg-red-950/80 border border-red-500/50 rounded-xl text-red-300 text-xs font-bold text-center">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="w-full bg-gradient-to-r from-[#003876] to-[#002f6c] hover:from-[#004b93] hover:to-[#003876] text-white font-bold py-3.5 px-6 rounded-2xl transition shadow-lg shadow-blue-950/40 text-sm uppercase tracking-wider flex items-center justify-center gap-2 border border-amber-400/40 cursor-pointer"
            >
              <span>Ingresar a Secretaría</span>
              <ArrowRight className="w-4 h-4 text-amber-300" />
            </button>
          </form>

          <div className="pt-3 text-center border-t border-slate-800">
            <p className="text-[11px] text-slate-400">
              Uso institucional para Secretaría y Gerencia · ENDE DEORURO S.A.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-slate-100 text-slate-900 pb-12"
      style={{ fontFamily: TAHOMA_FONT_FAMILY }}
    >
      {/* Header Institucional ENDE DEORURO */}
      <header className="relative bg-slate-950 text-white shadow-xl sticky top-0 z-30 border-b-2 border-amber-400/70 overflow-hidden print:hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-40 scale-105 pointer-events-none"
          style={{ backgroundImage: 'url(/banner_subestacion.png)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#001e47]/95 via-[#002f6c]/90 to-[#001530]/95 pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap justify-between items-center gap-3">
          <button
            type="button"
            onClick={() => setHomeSignal((n) => n + 1)}
            className="flex items-center gap-3.5 text-left cursor-pointer"
            title="Ir a la pantalla principal de Secretaría"
          >
            <div className="bg-white/95 p-2 rounded-xl shadow-md border border-white/60 shrink-0">
              <img
                src="/logo_ende_deoruro.png"
                alt="ENDE DEORURO"
                className="h-9 w-auto object-contain"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-white flex items-center gap-1.5">
                  <FolderOpen className="w-4 h-4 text-amber-300" />
                  <span>Secretaría · Archivos y Correspondencia</span>
                </h1>
                <span className="bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  ENDE DEORURO
                </span>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    activeDeskId === 'SECRETARIA_1515'
                      ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                      : 'bg-sky-500/25 text-sky-200 border-sky-400/50'
                  }`}
                >
                  {SECRETARIA_DESKS[activeDeskId].title}
                </span>
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {isSupervisor && (
              <div
                className="flex items-center gap-1 bg-slate-900/90 border border-amber-400/40 rounded-xl p-1"
                title="Vista de Supervisión: cambiar entre Secretaría 1 y Secretaría 2"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300 ml-1.5 shrink-0" />
                <button
                  type="button"
                  onClick={() => handleSupervisorSwitchDesk('SECRETARIA_1010')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    activeDeskId === 'SECRETARIA_1010'
                      ? 'bg-amber-400 text-[#001e47] shadow-sm'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  Secretaría 1
                </button>
                <button
                  type="button"
                  onClick={() => handleSupervisorSwitchDesk('SECRETARIA_1515')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    activeDeskId === 'SECRETARIA_1515'
                      ? 'bg-amber-400 text-[#001e47] shadow-sm'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  Secretaría 2
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setHomeSignal((n) => n + 1)}
              className="flex items-center gap-1.5 bg-[#003876]/85 hover:bg-[#004b93] text-white px-3 py-2 rounded-xl text-xs font-bold transition border border-white/20 cursor-pointer"
              title="Volver a Mis Archivos en Secretaría"
            >
              <Home className="w-3.5 h-3.5 text-amber-300" />
              <span>Menú Principal</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 bg-red-950/50 hover:bg-red-900/80 text-red-200 px-3 py-2 rounded-xl text-xs font-bold transition border border-red-500/30 cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cerrar Sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <ModuloSecretaria
          key={activeDeskId}
          deskId={activeDeskId}
          currentUserName={SECRETARIA_DESKS[activeDeskId].title}
          homeSignal={homeSignal}
        />
      </main>
    </div>
  );
}
