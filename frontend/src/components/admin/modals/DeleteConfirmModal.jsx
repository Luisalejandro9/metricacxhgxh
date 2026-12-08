/**
 * @fileoverview Modal administrativo de confirmación para acciones sensibles sobre
 * cuentas de usuario: limpiar datos, eliminar perfil/sesiones, banear o desbanear.
 */
import React from 'react';
import { AlertCircle, LogOut, Trash2, Eraser, Ban, UserRoundCheck } from 'lucide-react';

/**
 * Diálogo modal con mensajes y advertencias adaptados al modo de acción administrativa.
 * @param {object} props
 * @param {boolean} props.show - Controla la visibilidad del modal.
 * @param {object|null} props.targetUser - Usuario objetivo sobre el que se aplicará la acción.
 * @param {'clear'|'delete'|'ban'|'unban'} [props.mode='delete'] - Tipo de acción a confirmar.
 * @param {boolean} props.isDeleting - Deshabilita botones mientras se ejecuta la operación.
 * @param {Function} props.onCancel - Cancela la operación y cierra el modal.
 * @param {Function} props.onConfirm - Ejecuta la acción confirmada.
 */
function DeleteConfirmModal({
  show,
  targetUser,
  mode = 'delete',
  isDeleting,
  onCancel,
  onConfirm
}) {
  if (!show || !targetUser) return null;

  // Configuración de textos e icono según el modo seleccionado
  const config = {
    clear: {
      title: '¿Limpiar solo los datos?',
      description: <>Se eliminarán las métricas registradas de <strong>{targetUser.email}</strong>. El perfil y su sesión actual permanecerán activos.</>,
      warning: 'No se cerrará ninguna sesión ni se quitará el acceso.',
      action: 'Limpiar datos',
      Icon: Eraser
    },
    delete: {
      title: '¿Limpiar datos y cerrar sesión?',
      description: <>Se eliminarán las métricas y el perfil de <strong>{targetUser.email}</strong> del directorio, y se cerrarán sus sesiones activas. La cuenta de autenticación no se elimina.</>,
      warning: 'Esto cerrará su sesión de forma remota en todos sus dispositivos.',
      action: 'Limpiar y cerrar',
      Icon: LogOut
    },
    ban: {
      title: '¿Banear a este usuario?',
      description: <>Se deshabilitará el acceso de <strong>{targetUser.email}</strong> a la plataforma y se revocarán sus sesiones renovables. Sus métricas y perfil se conservarán.</>,
      warning: 'El usuario no podrá utilizar la plataforma mientras esté baneado.',
      action: 'Confirmar baneo',
      Icon: Ban
    },
    unban: {
      title: '¿Desbanear a este usuario?',
      description: <>Se rehabilitará el acceso de <strong>{targetUser.email}</strong>. Sus métricas existentes se conservarán, excepto las que hayan sido limpiadas previamente.</>,
      warning: 'El usuario podrá volver a iniciar sesión.',
      action: 'Desbanear usuario',
      Icon: UserRoundCheck
    }
  }[mode] || {
    title: '¿Confirmar acción?',
    description: <>Se aplicará la acción a <strong>{targetUser.email}</strong>.</>,
    warning: 'Esta acción requiere confirmación.',
    action: 'Confirmar',
    Icon: AlertCircle
  };

  const ActionIcon = config.Icon;
  return (
    <div className="login-overlay drilldown-modal delete-confirm-overlay" style={{ zIndex: 3000 }}>
      <div className="modal delete-confirm-card">
        {/* ICONO DE ALERTA */}
        <div className="modal-header delete-confirm-icon-wrap">
          <div className="delete-confirm-icon">
            <AlertCircle size={32} />
          </div>
        </div>

        {/* TÍTULO, DESCRIPCIÓN Y AVISO */}
        <h2 className="delete-confirm-title">{config.title}</h2>
        <p className="delete-confirm-description">{config.description}</p>
        <div className="delete-confirm-warning">
          <ActionIcon size={16} />
          <span>{config.warning}</span>
        </div>

        {/* BOTONES DE CONFIRMACIÓN */}
        <div className="modal-footer delete-confirm-actions">
          <button className="btn btn-secondary" onClick={onCancel} disabled={isDeleting}>Cancelar</button>
          <button className="btn delete-confirm-submit" onClick={onConfirm} disabled={isDeleting}>
            <ActionIcon size={16} />
            {isDeleting ? 'Procesando...' : config.action}
          </button>
        </div>
      </div>
    </div>
  );
}

export default DeleteConfirmModal;
