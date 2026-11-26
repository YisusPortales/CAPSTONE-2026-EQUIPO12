import hashlib
import math
import time
from django.core.cache import cache
from datetime import date
from functools import wraps
from django.db import transaction
from django.db.models import Avg
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_http_methods, require_POST
from django_countries.fields import Country
from django.http import Http404, HttpResponseNotAllowed, JsonResponse
from .forms import ResenaForm, SolicitudReservaForm
from .models import CategoriaFoto, Foto, Huesped, Resena, SolicitudReserva, Video, CATEGORIAS_EXPERIENCIA



def solo_personal(vista):
    """Solo el personal con sesión ve estas páginas; el resto recibe un 404, sin pistas."""
    @wraps(vista)
    def envuelta(request, *args, **kwargs):
        if not (request.user.is_active and request.user.is_staff):
            raise Http404
        return vista(request, *args, **kwargs)
    return envuelta

@require_http_methods(["GET", "POST"])
def solicitar_reserva(request):
    """Página de inicio: contiene el sitio y el formulario de reserva."""
    if request.method == "POST":
        form = SolicitudReservaForm(request.POST)
        if form.is_valid():
            form.save()
            # Redirigir tras guardar evita reenviar el formulario al recargar.
            return redirect("reservas:gracias")
    else:
        form = SolicitudReservaForm()
    contexto = {
        "form": form,
        "luna_fotos": Foto.objects.filter(activa=True, categoria=CategoriaFoto.LUNA),
        "luna_videos": Video.objects.filter(activo=True, categoria=CategoriaFoto.LUNA),
        "arena_fotos": Foto.objects.filter(activa=True, categoria=CategoriaFoto.ARENA),
        "arena_videos": Video.objects.filter(activo=True, categoria=CategoriaFoto.ARENA),
        "tour_fotos": Foto.objects.filter(activa=True, categoria=CategoriaFoto.TOUR),
        "tour_videos": Video.objects.filter(activo=True, categoria=CategoriaFoto.TOUR),
        "talleres_fotos": Foto.objects.filter(activa=True, categoria=CategoriaFoto.TALLERES),
        "talleres_videos": Video.objects.filter(activo=True, categoria=CategoriaFoto.TALLERES),
    }
    return render(request, "reservas/inicio.html", contexto)


@require_http_methods(["GET"])
def gracias(request):
    return render(request, "reservas/gracias.html")


@require_http_methods(["GET"])
def disponibilidad(request):
    """Devuelve un aviso breve (HTML) según las fechas elegidas. Lo usa htmx."""
    try:
        llegada = date.fromisoformat(request.GET.get("fecha_llegada", ""))
        salida = date.fromisoformat(request.GET.get("fecha_salida", ""))
    except ValueError:
        # Faltan fechas o están incompletas: no se muestra nada.
        return render(request, "reservas/_disponibilidad.html", {"estado": ""})

    if salida <= llegada:
        estado = "invalido"
    elif SolicitudReserva.hay_conflicto(llegada, salida):
        estado = "ocupado"
    else:
        estado = "libre"
    return render(request, "reservas/_disponibilidad.html", {"estado": estado})

@require_http_methods(["GET"])
def fechas_ocupadas(request):
    """Rangos de estadías confirmadas (sin nombres ni datos personales). Lo usa el calendario."""
    hoy = timezone.localdate()
    estadias = SolicitudReserva.objects.filter(
        estado=SolicitudReserva.Estado.CONFIRMADA, fecha_salida__gt=hoy
    ).values_list("fecha_llegada", "fecha_salida")
    return JsonResponse({"ocupadas": [[a.isoformat(), s.isoformat()] for a, s in estadias]})

@require_http_methods(["GET"])
def resenas(request):
    """Solo lectura: reseñas aprobadas y promedio."""
    aprobadas = Resena.objects.filter(aprobada=True)
    return render(request, "reservas/resenas.html", {
        "resenas": aprobadas,
        "promedio": aprobadas.aggregate(p=Avg("puntuacion"))["p"],
        "enviada": request.GET.get("enviada") == "1",
    })

ESPERA_RESENA = 5 * 60  # segundos entre reseñas de una misma conexión


def _clave_resena(request):
    """Huella de la IP del visitante (no se guarda la IP en claro)."""
    ip = request.META.get("REMOTE_ADDR", "")
    return "resena:" + hashlib.sha256(ip.encode()).hexdigest()[:24]

def _segundos_restantes(request):
    """Segundos que faltan para que esta conexión pueda enviar otra reseña."""
    ultimo = cache.get(_clave_resena(request))
    if ultimo is None:
        return 0
    return max(0, math.ceil(ultimo + ESPERA_RESENA - time.time()))

@require_http_methods(["GET", "POST"])
def resena_nueva(request):
    """Formulario para escribir una reseña; al enviarla, vuelve a la lista."""
    contexto = {"flag_patron": Country("XX").flag}
    faltan = _segundos_restantes(request)
    if request.method == "POST":
        form = ResenaForm(request.POST)
        if faltan > 0:
            # Envió otra reseña hace menos de 5 minutos.
            contexto.update({"form": form, "espera_segundos": faltan})
            return render(request, "reservas/formulario_resena.html", contexto, status=429)
        if form.is_valid():
            cache.set(_clave_resena(request), time.time(), ESPERA_RESENA)
            if not form.cleaned_data["sitio_web"]:  # si está lleno, es un bot
                resena = form.save(commit=False)
                resena.aprobada = True  # se publica de inmediato
                resena.save()
            return redirect(f"{reverse('reservas:resenas')}?enviada=1")
    else:
        form = ResenaForm()
    contexto.update({"form": form, "espera_segundos": faltan})
    return render(request, "reservas/formulario_resena.html", contexto)

# Panel de gestión (solo personal autorizado)

ACCIONES_SOLICITUD = {
    "confirmar": SolicitudReserva.Estado.CONFIRMADA,
    "rechazar": SolicitudReserva.Estado.RECHAZADA,
    "reabrir": SolicitudReserva.Estado.PENDIENTE,
}


def _resumen():
    hoy = timezone.localdate()
    return {
        "n_pendientes": SolicitudReserva.objects.filter(
            estado=SolicitudReserva.Estado.PENDIENTE
        ).count(),
        "n_resenas_pendientes": Resena.objects.filter(aprobada=False).count(),
        "proximas": SolicitudReserva.objects.filter(
            estado=SolicitudReserva.Estado.CONFIRMADA, fecha_salida__gte=hoy
        ).select_related("huesped").order_by("fecha_llegada")[:5],
    }


def _con_conflicto(solicitud):
    """Marca si una solicitud pendiente se cruza con una estadía ya confirmada."""
    solicitud.conflicto = (
        solicitud.estado == SolicitudReserva.Estado.PENDIENTE
        and SolicitudReserva.hay_conflicto(
            solicitud.fecha_llegada, solicitud.fecha_salida, solicitud.pk
        )
    )
    return solicitud

@solo_personal
def gestion(request):
    estado = request.GET.get("estado", SolicitudReserva.Estado.PENDIENTE)
    solicitudes = SolicitudReserva.objects.select_related("huesped").prefetch_related(
        "habitaciones"
    )
    if estado in SolicitudReserva.Estado.values:
        solicitudes = solicitudes.filter(estado=estado)
    else:
        estado = "todas"
    orden = "creada_en" if estado == SolicitudReserva.Estado.PENDIENTE else "-creada_en"
    solicitudes = [_con_conflicto(s) for s in solicitudes.order_by(orden)[:50]]
    return render(request, "reservas/gestion.html", {
        "solicitudes": solicitudes,
        "resenas": Resena.objects.order_by("aprobada", "-creada")[:30],
        "estado": estado,
        "estados": SolicitudReserva.Estado.choices,
        **_resumen(),
    })


@solo_personal
@require_POST
def gestion_solicitud(request, pk, accion):
    if accion not in ACCIONES_SOLICITUD:
        raise Http404
    error = ""
    with transaction.atomic():
        solicitud = get_object_or_404(
            SolicitudReserva.objects.select_related("huesped"), pk=pk
        )
        nuevo = ACCIONES_SOLICITUD[accion]
        if nuevo == SolicitudReserva.Estado.CONFIRMADA and SolicitudReserva.hay_conflicto(
            solicitud.fecha_llegada, solicitud.fecha_salida, solicitud.pk
        ):
            error = "No se puede confirmar: ya hay una estadía confirmada en esas fechas."
        else:
            solicitud.estado = nuevo
            solicitud.save(update_fields=["estado", "actualizada_en"])
    return render(request, "reservas/_gestion_solicitud.html", {
        "s": _con_conflicto(solicitud), "error": error, "oob": True, **_resumen(),
    })


@solo_personal
@require_POST
def gestion_resena(request, pk, accion):
    resena = get_object_or_404(Resena, pk=pk)
    if accion == "eliminar":
        resena.delete()
        return render(request, "reservas/_gestion_resena.html", {
            "eliminada": True, "oob": True, **_resumen(),
        })
    if accion in ("aprobar", "ocultar"):
        resena.aprobada = accion == "aprobar"
        resena.save(update_fields=["aprobada"])
        return render(request, "reservas/_gestion_resena.html", {
            "r": resena, "oob": True, **_resumen(),
        })
    raise Http404

def galeria(request):
    fotos = Foto.objects.filter(activa=True).exclude(categoria__in=CATEGORIAS_EXPERIENCIA)
    videos = Video.objects.filter(activo=True).exclude(categoria__in=CATEGORIAS_EXPERIENCIA)
    presentes = set(fotos.values_list("categoria", flat=True))
    categorias = [(valor, nombre) for valor, nombre in CategoriaFoto.choices if valor in presentes]
    return render(request, "reservas/galeria.html", {
        "fotos": fotos, "videos": videos, "categorias": categorias,
    })