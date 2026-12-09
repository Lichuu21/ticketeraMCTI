from rest_framework import viewsets, permissions, status
from rest_framework.decorators import api_view, permission_classes, action
from rest_framework.response import Response
from core.models import (
    SiteSetting, Usuario, Tablero, TableroUsuario, Ticket,
    Comentario, Notificacion, WallpaperGroup, Wallpaper, Rol, Group
)
from core.permissions import get_permisos_usuario, check_permiso, is_global_admin
from .serializers import (
    UsuarioSerializer, TableroSerializer, TableroUsuarioSerializer,
    TicketSerializer, ComentarioSerializer, NotificacionSerializer,
    SiteSettingSerializer, WallpaperGroupSerializer, WallpaperSerializer,
    WallpaperThumbSerializer, RolSerializer, GroupSerializer
)
import os
from django.conf import settings


class IsAuthenticatedOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return request.user and request.user.is_authenticated


class RolViewSet(viewsets.ModelViewSet):
    queryset = Rol.objects.all()
    serializer_class = RolSerializer
    permission_classes = [permissions.IsAuthenticated]
    ordering_fields = ['nombre']

    def get_queryset(self):
        # Asegurar que exista el rol global 'Administrador' con todos los permisos por defecto
        admin_rol, created = Rol.objects.get_or_create(
            nombre='Administrador',
            defaults={
                'permisos': {
                    'gestion_usuarios_global': True,
                    'ver_tablero': True,
                    'crear_tickets': True,
                    'editar_tickets': True,
                    'mover_tarjetas': True,
                    'eliminar_tickets': True,
                    'gestionar_comentarios': True,
                    'ver_estadisticas': True,
                    'gestionar_usuarios': True,
                }
            }
        )
        if not created and not admin_rol.permisos:
            admin_rol.permisos = {
                'gestion_usuarios_global': True,
                'ver_tablero': True,
                'crear_tickets': True,
                'editar_tickets': True,
                'mover_tarjetas': True,
                'eliminar_tickets': True,
                'gestionar_comentarios': True,
                'ver_estadisticas': True,
                'gestionar_usuarios': True,
            }
            admin_rol.save(update_fields=['permisos'])
        return super().get_queryset()

    def create(self, request, *args, **kwargs):
        if not request.user.is_superuser:
            return Response({'error': 'Solo el Superadmin puede crear roles'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        if not request.user.is_superuser:
            return Response({'error': 'Solo el Superadmin puede editar roles'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if not request.user.is_superuser:
            return Response({'error': 'Solo el Superadmin puede editar roles'}, status=status.HTTP_403_FORBIDDEN)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if not request.user.is_superuser:
            return Response({'error': 'Solo el Superadmin puede eliminar roles'}, status=status.HTTP_403_FORBIDDEN)
        instance = self.get_object()
        if instance.nombre.lower() == 'administrador':
            return Response({'error': 'No se puede eliminar el rol Administrador del sistema'}, status=status.HTTP_400_BAD_REQUEST)
        return super().destroy(request, *args, **kwargs)


class GroupViewSet(viewsets.ModelViewSet):
    queryset = Group.objects.all()
    serializer_class = GroupSerializer
    permission_classes = [permissions.IsAuthenticated]
    ordering_fields = ['nombre']


class UsuarioViewSet(viewsets.ModelViewSet):
    queryset = Usuario.objects.all()
    serializer_class = UsuarioSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['email', 'username']
    ordering_fields = ['nombre', 'apellido', 'email', 'id']

    def get_queryset(self):
        qs = super().get_queryset()
        search = self.request.query_params.get('search')
        if search:
            from django.db.models import Q
            qs = qs.filter(
                Q(nombre__icontains=search) |
                Q(apellido__icontains=search) |
                Q(email__icontains=search)
            )
        return qs

    def _sanitize_roles_and_perms(self, request, target_instance=None):
        """Solo el Superadmin (is_superuser) puede asignar/quitar is_superuser o el rol Administrador."""
        data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)
        if not request.user.is_superuser:
            data.pop('is_superuser', None)
            admin_rol = Rol.objects.filter(nombre__iexact='Administrador').first()
            if admin_rol and 'roles' in data and isinstance(data['roles'], list):
                had_admin = bool(target_instance and target_instance.roles.filter(id=admin_rol.id).exists())
                filtered = [r for r in data['roles'] if int(r) != admin_rol.id]
                if had_admin:
                    filtered.append(admin_rol.id)
                data['roles'] = filtered
        return data

    def create(self, request, *args, **kwargs):
        if not is_global_admin(request.user):
            return Response({'error': 'No tienes permisos para crear usuarios'}, status=status.HTTP_403_FORBIDDEN)
        data = self._sanitize_roles_and_perms(request)
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.id != request.user.id and not is_global_admin(request.user):
            return Response({'error': 'No tienes permisos para editar otros usuarios'}, status=status.HTTP_403_FORBIDDEN)
        if instance.is_superuser and not request.user.is_superuser:
            return Response({'error': 'Solo un Superadmin puede editar a otro Superadmin'}, status=status.HTTP_403_FORBIDDEN)
        data = self._sanitize_roles_and_perms(request, instance)
        partial = kwargs.pop('partial', False)
        serializer = self.get_serializer(instance, data=data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)

    def partial_update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if not is_global_admin(request.user):
            return Response({'error': 'No tienes permisos para eliminar usuarios'}, status=status.HTTP_403_FORBIDDEN)
        if instance.is_superuser and not request.user.is_superuser:
            return Response({'error': 'No se puede eliminar a un Superadmin'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'], url_path='reset-password')
    def reset_password(self, request, pk=None):
        if not (request.user.is_superuser or is_global_admin(request.user)):
            return Response(
                {'error': 'No tienes permisos de administrador para restablecer contraseñas'},
                status=status.HTTP_403_FORBIDDEN
            )
        user = self.get_object()
        new_password = request.data.get('password') or request.data.get('new_password') or 'Cti1234'
        debe_cambiar = request.data.get('debe_cambiar_password', True)

        if len(new_password) < 4:
            return Response(
                {'error': 'La contraseña debe tener al menos 4 caracteres'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.debe_cambiar_password = bool(debe_cambiar)
        user.save()

        return Response({
            'status': 'ok',
            'message': f'Contraseña restablecida correctamente para {user.email}',
            'temporary_password': new_password,
            'debe_cambiar_password': user.debe_cambiar_password,
        })


class TableroViewSet(viewsets.ModelViewSet):
    queryset = Tablero.objects.all()
    serializer_class = TableroSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['creador', 'tipo']
    ordering_fields = ['created_at', 'nombre']

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Tablero.objects.none()
        if user.is_superuser:
            return Tablero.objects.all()

        from django.db.models import Q
        tablero_ids = TableroUsuario.objects.filter(usuario=user).values_list('tablero_id', flat=True)
        return Tablero.objects.filter(Q(creador=user) | Q(id__in=tablero_ids)).distinct()

    def perform_create(self, serializer):
        tablero = serializer.save(creador=self.request.user)
        TableroUsuario.objects.get_or_create(
            tablero=tablero,
            usuario=self.request.user,
            defaults={'rol_en_tablero': 'Administrador'}
        )
    def _check_admin(self, request, instance=None):
        tablero_id = instance.id if instance else (self.kwargs.get('pk') or request.data.get('id'))
        if tablero_id:
            from core.permissions import is_tablero_admin
            if not is_tablero_admin(request.user, int(tablero_id)):
                return Response(
                    {"error": "Solo el administrador del tablero puede editar o eliminar este tablero."},
                    status=status.HTTP_403_FORBIDDEN
                )
        return None

    def update(self, request, *args, **kwargs):
        tablero = self.get_object()
        denied = self._check_admin(request, tablero)
        if denied:
            return denied
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        tablero = self.get_object()
        denied = self._check_admin(request, tablero)
        if denied:
            return denied
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        try:
            instance = self.get_object()
            denied = self._check_admin(request, instance)
            if denied:
                return denied
            instance.delete()
            return Response(
                {"detail": "Tablero eliminado correctamente."},
                status=status.HTTP_200_OK
            )
        except Tablero.DoesNotExist:
            return Response(
                {"detail": "No Tablero matches the given query."},
                status=status.HTTP_404_NOT_FOUND
            )

class TableroUsuarioViewSet(viewsets.ModelViewSet):
    queryset = TableroUsuario.objects.all()
    serializer_class = TableroUsuarioSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['tablero', 'usuario', 'tablero_id', 'usuario_id']
    ordering_fields = ['id']

    def _check_gestionar_usuarios(self, request):
        tablero_id = request.data.get('tablero_id') or request.query_params.get('tablero_id')
        if tablero_id and not check_permiso(request.user, int(tablero_id), 'gestionar_usuarios'):
            return Response({'error': 'No tienes permiso para gestionar usuarios'}, status=403)
        return None

    def create(self, request, *args, **kwargs):
        denied = self._check_gestionar_usuarios(request)
        if denied:
            return denied
        return super().create(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        denied = self._check_gestionar_usuarios(request)
        if denied:
            return denied
        return super().destroy(request, *args, **kwargs)


class TicketViewSet(viewsets.ModelViewSet):
    queryset = Ticket.objects.all()
    serializer_class = TicketSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['tablero', 'tablero_id', 'estado', 'prioridad']
    ordering_fields = ['posicion', 'fecha_creacion', 'id', 'prioridad']

    def get_queryset(self):
        qs = super().get_queryset()
        tablero_id = self.request.query_params.get('tablero_id')
        if tablero_id:
            qs = qs.filter(tablero_id=tablero_id)
        return qs

    def _check_tablero_permiso(self, request, permiso):
        tablero_id = request.data.get('tablero_id') or request.query_params.get('tablero_id')
        if not tablero_id:
            ticket_id = request.data.get('ticket_id') or request.query_params.get('ticket_id') or self.kwargs.get('pk')
            if ticket_id:
                try:
                    ticket = Ticket.objects.get(pk=ticket_id)
                    tablero_id = ticket.tablero_id
                except Ticket.DoesNotExist:
                    pass
        if tablero_id and not check_permiso(request.user, int(tablero_id), permiso):
            return Response({'error': f'No tienes permiso de {permiso}'}, status=403)
        return None

    def create(self, request, *args, **kwargs):
        denied = self._check_tablero_permiso(request, 'crear_tickets')
        if denied:
            return denied
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        denied = self._check_tablero_permiso(request, 'editar_tickets')
        if denied:
            return denied
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        denied = self._check_tablero_permiso(request, 'editar_tickets')
        if denied:
            return denied
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        denied = self._check_tablero_permiso(request, 'eliminar_tickets')
        if denied:
            return denied
        ticket = self.get_object()
        ticket.delete()
        return Response({'deleted': 1})

    @action(detail=False, methods=['post'], url_path='reorder')
    def reorder(self, request):
        from django.db import transaction
        columnas = request.data.get('columnas', {})
        if not columnas or not isinstance(columnas, dict):
            return Response({'error': 'Payload invalido'}, status=400)

        updates = []
        for estado, ticket_ids in columnas.items():
            for idx, ticket_id in enumerate(ticket_ids):
                updates.append((ticket_id, estado, idx))

        if not updates:
            return Response({'status': 'no-op'})

        try:
            with transaction.atomic():
                for ticket_id, estado, posicion in updates:
                    Ticket.objects.filter(pk=ticket_id).update(estado=estado, posicion=posicion)
        except Exception as e:
            return Response({'error': str(e)}, status=500)

        return Response({'status': 'ok', 'updated': len(updates)})

    @action(detail=False, methods=['post'], url_path='bulk-import')
    def bulk_import(self, request):
        from django.db import transaction
        tablero_id = request.data.get('tablero_id')
        tickets_data = request.data.get('tickets', [])

        if not tablero_id:
            return Response({'error': 'tablero_id es requerido'}, status=400)
        if not tickets_data or not isinstance(tickets_data, list):
            return Response({'error': 'Se requiere una lista de tickets para importar'}, status=400)

        from core.permissions import check_permiso, is_tablero_admin
        if not (is_tablero_admin(request.user, int(tablero_id)) or check_permiso(request.user, int(tablero_id), 'crear_tickets')):
            return Response({'error': 'No tienes permisos para crear tickets en este tablero'}, status=403)

        try:
            tablero = Tablero.objects.get(pk=tablero_id)
        except Tablero.DoesNotExist:
            return Response({'error': 'Tablero no encontrado'}, status=404)

        columnas_disponibles = tablero.columnas or ['Solicitud', 'En proceso', 'En espera', 'Resuelto']
        columna_default = columnas_disponibles[0] if columnas_disponibles else 'Solicitud'

        created_tickets = []
        try:
            with transaction.atomic():
                for idx, t in enumerate(tickets_data):
                    titulo = str(t.get('titulo') or '').strip()
                    if not titulo:
                        continue

                    estado = str(t.get('estado') or '').strip()
                    if not estado or estado not in columnas_disponibles:
                        matched = next((c for c in columnas_disponibles if c.lower() == estado.lower()), None)
                        estado = matched if matched else columna_default

                    prioridad = str(t.get('prioridad') or 'Media').strip().capitalize()
                    if prioridad not in ['Baja', 'Media', 'Alta', 'Urgente', 'Nota']:
                        prioridad = 'Media'

                    checklist = t.get('checklist') or []
                    if isinstance(checklist, str):
                        try:
                            import json
                            checklist = json.loads(checklist)
                        except Exception:
                            checklist = []

                    ticket_obj = Ticket(
                        tablero=tablero,
                        titulo=titulo,
                        descripcion=str(t.get('descripcion') or '').strip(),
                        estado=estado,
                        prioridad=prioridad,
                        area=str(t.get('area') or '').strip(),
                        responsable=str(t.get('responsable') or '').strip(),
                        solicitante=str(t.get('solicitante') or '').strip(),
                        seccion_solicitante=str(t.get('seccion_solicitante') or '').strip(),
                        email_solicitante=str(t.get('email_solicitante') or '').strip(),
                        checklist=checklist if isinstance(checklist, list) else [],
                        posicion=idx
                    )
                    created_tickets.append(ticket_obj)

                if created_tickets:
                    Ticket.objects.bulk_create(created_tickets)

        except Exception as e:
            return Response({'error': f'Error durante la importación: {str(e)}'}, status=500)

        return Response({
            'status': 'ok',
            'imported': len(created_tickets),
            'message': f'Se importaron {len(created_tickets)} tickets exitosamente.'
        })

class ComentarioViewSet(viewsets.ModelViewSet):
    queryset = Comentario.objects.all()
    serializer_class = ComentarioSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['ticket', 'ticket_id', 'usuario']
    ordering_fields = ['created_at']

    def get_queryset(self):
        qs = super().get_queryset()
        ticket_id = self.request.query_params.get('ticket_id')
        if ticket_id:
            qs = qs.filter(ticket_id=ticket_id)
        return qs

    def _check_comentario_permiso(self, request):
        ticket_id = request.data.get('ticket_id') or request.query_params.get('ticket_id')
        if not ticket_id:
            comentario_id = request.data.get('comentario_id') or request.query_params.get('comentario_id') or self.kwargs.get('pk')
            if comentario_id:
                try:
                    c = Comentario.objects.get(pk=comentario_id)
                    ticket_id = c.ticket_id
                except Comentario.DoesNotExist:
                    pass
        if ticket_id:
            try:
                ticket = Ticket.objects.get(pk=ticket_id)
                if not check_permiso(request.user, ticket.tablero_id, 'gestionar_comentarios'):
                    return Response({'error': 'No tienes permiso para gestionar comentarios'}, status=403)
            except Ticket.DoesNotExist:
                pass
        return None

    def create(self, request, *args, **kwargs):
        denied = self._check_comentario_permiso(request)
        if denied:
            return denied
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(usuario=self.request.user)

    def destroy(self, request, *args, **kwargs):
        denied = self._check_comentario_permiso(request)
        if denied:
            return denied
        instance = self.get_object()
        instance.delete()
        return Response({'status': 'deleted', 'id': self.kwargs.get('pk')}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post', 'delete'])
    def eliminar(self, request, pk=None):
        denied = self._check_comentario_permiso(request)
        if denied:
            return denied
        instance = self.get_object()
        instance.delete()
        return Response({'status': 'deleted', 'id': pk}, status=status.HTTP_200_OK)


class NotificacionViewSet(viewsets.ModelViewSet):
    queryset = Notificacion.objects.all()
    serializer_class = NotificacionSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['usuario', 'usuario_id', 'leida', 'ticket', 'ticket_id']
    ordering_fields = ['created_at']

    def get_queryset(self):
        return Notificacion.objects.filter(usuario=self.request.user, leida=False)


class WallpaperGroupViewSet(viewsets.ModelViewSet):
    queryset = WallpaperGroup.objects.all()
    serializer_class = WallpaperGroupSerializer
    permission_classes = [permissions.IsAuthenticated]
    ordering_fields = ['orden', 'nombre']


class WallpaperViewSet(viewsets.ModelViewSet):
    queryset = Wallpaper.objects.all()
    serializer_class = WallpaperSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['group', 'activo']
    ordering_fields = ['nombre', 'created_at']


@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def health_check(request):
    return Response({'status': 'ok'})


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def login_view(request):
    from django.contrib.auth import authenticate, login
    from django.db import models
    email_or_username = request.data.get('email', '').strip()
    password = request.data.get('password', '')

    user = authenticate(request, username=email_or_username, password=password)

    if user is None and email_or_username:
        user_obj = Usuario.objects.filter(
            models.Q(email__iexact=email_or_username) | models.Q(username__iexact=email_or_username)
        ).first()

        if user_obj:
            user = authenticate(request, username=user_obj.email, password=password)

    if user is not None:
        login(request, user)
        return Response(UsuarioSerializer(user).data)

    return Response({'error': 'Credenciales inválidas'}, status=400)


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def register_view(request):
    data = request.data
    email = data.get('email', '').strip()
    password = data.get('password', '')
    nombre = data.get('nombre', '')
    apellido = data.get('apellido', '')
    dependencia = data.get('dependencia', '')

    if not email or not password:
        return Response({'error': 'El correo y la contraseña son requeridos'}, status=400)

    if not nombre:
        nombre = email.split('@')[0].title()
    if not apellido:
        apellido = ''

    try:
        user = Usuario.objects.create_user(
            email=email,
            password=password,
            nombre=nombre,
            apellido=apellido,
            dependencia=dependencia,
            debe_cambiar_password=True,
        )
        return Response(UsuarioSerializer(user).data, status=201)
    except Exception as e:
        return Response({'error': str(e)}, status=400)


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def logout_view(request):
    from django.contrib.auth import logout
    logout(request)
    return Response({'status': 'ok'})


@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def me_view(request):
    if request.user and request.user.is_authenticated:
        return Response(UsuarioSerializer(request.user).data)
    return Response({'authenticated': False}, status=200)

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def change_password_view(request):
    from django.contrib.auth import update_session_auth_hash
    user = request.user
    new_password = request.data.get('new_password', '')
    if not new_password or len(new_password) < 6:
        return Response({'error': 'La contraseña debe tener al menos 6 caracteres'}, status=400)
    user.set_password(new_password)
    user.debe_cambiar_password = False
    user.save()
    update_session_auth_hash(request, user)
    return Response({'status': 'ok'})

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def reset_password_view(request):
    email = request.data.get('email', '').strip()
    new_password = request.data.get('new_password', '')
    if not email:
        return Response({'error': 'Se requiere un correo electrónico'}, status=400)
    try:
        user = Usuario.objects.get(email__iexact=email)
        if not new_password:
            new_password = 'Cti1234'
        user.set_password(new_password)
        user.debe_cambiar_password = True
        user.save()
        return Response({
            'status': 'ok',
            'message': f'Contraseña restablecida para {email}',
            'temporary_password': new_password
        })
    except Usuario.DoesNotExist:
        return Response({'status': 'ok', 'message': 'Si el correo existe, se procesó la solicitud'})

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def create_user_admin_view(request):
    data = request.data
    email = data.get('email', '').strip()
    password = data.get('password', 'Cti1234')
    nombre = data.get('nombre', '')
    apellido = data.get('apellido', '')
    dependencia = data.get('dependencia', '')
    is_superuser = data.get('is_superuser', False)

    if not email:
        return Response({'error': 'El correo electrónico es requerido'}, status=400)

    try:
        user = Usuario.objects.create_user(
            email=email,
            password=password,
            nombre=nombre or email.split('@')[0].title(),
            apellido=apellido,
            dependencia=dependencia,
            is_superuser=is_superuser,
            debe_cambiar_password=True,
        )
        return Response(UsuarioSerializer(user).data, status=201)
    except Exception as e:
        return Response({'error': str(e)}, status=400)

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def upload_file(request, bucket, path):
    file = request.FILES.get('file')
    if not file:
        return Response({'error': 'No file provided'}, status=400)

    config = SiteSetting.load()

    ext = os.path.splitext(file.name)[1].lower().lstrip('.')
    if ext not in config.allowed_file_types:
        return Response({
            'error': f'Tipo de archivo no permitido: .{ext}',
            'allowed': config.allowed_file_types
        }, status=400)

    max_bytes = config.max_file_size_mb * 1024 * 1024
    if file.size > max_bytes:
        return Response({
            'error': f'El archivo excede el límite de {config.max_file_size_mb}MB'
        }, status=400)

    upload_dir = os.path.join(settings.MEDIA_ROOT, bucket)
    os.makedirs(upload_dir, exist_ok=True)

    file_path = os.path.join(upload_dir, path)
    os.makedirs(os.path.dirname(file_path), exist_ok=True)

    with open(file_path, 'wb+') as dest:
        for chunk in file.chunks():
            dest.write(chunk)

    return Response({'path': f'{bucket}/{path}', 'url': f'/media/{bucket}/{path}'})

@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def serve_media(request, bucket, path):
    import mimetypes
    from django.http import FileResponse
    file_path = os.path.join(settings.MEDIA_ROOT, bucket, path)
    if not os.path.exists(file_path):
        return Response({'error': 'File not found'}, status=404)
    content_type = mimetypes.guess_type(file_path)[0] or 'application/octet-stream'
    return FileResponse(open(file_path, 'rb'), content_type=content_type)

@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def ticket_view(request, id):
    try:
        ticket = Ticket.objects.get(id=id)
        return Response(TicketSerializer(ticket).data)
    except Ticket.DoesNotExist:
        return Response({'error': 'Ticket not found'}, status=404)


@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def lastticket_view(request):
    ticket = Ticket.objects.all().order_by('-fecha_creacion').first()
    if not ticket:
        return Response([])
    return Response([TicketSerializer(ticket).data])

@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def tablero_usuarios_get_by_id_view(request, id):
    from django.db.models import Q
    tablero_usuarios = TableroUsuario.objects.filter(Q(usuario_id=id) | Q(tablero_id=id))
    return Response(TableroUsuarioSerializer(tablero_usuarios, many=True).data)

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def create_board_view(request):
    creador = request.user if (request.user and request.user.is_authenticated) else Usuario.objects.get(id=request.data.get('creador_id', ''))
    tablero = Tablero.objects.create(
        nombre=request.data.get('nombre', ''),
        creador=creador,
        tipo=request.data.get('tipo', 'Trabajo'),
        columnas=request.data.get('columnas', []),
    )
    if creador:
        TableroUsuario.objects.get_or_create(
            tablero=tablero,
            usuario=creador,
            defaults={'rol_en_tablero': 'Administrador'}
        )
    return Response(TableroSerializer(tablero).data, status=201)

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def rename_column_view(request):
    tablero_id = request.data.get('tablero_id')
    old_name = request.data.get('old_name')
    new_name = request.data.get('new_name')
    if not all([tablero_id, old_name, new_name]):
        return Response({'error': 'tablero_id, old_name y new_name son requeridos'}, status=400)
    updated = Ticket.objects.filter(tablero_id=tablero_id, estado=old_name).update(estado=new_name)
    return Response({'updated': updated})

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def move_orphan_tickets_view(request):
    tablero_id = request.data.get('tablero_id')
    ticket_ids = request.data.get('ticket_ids', [])
    new_estado = request.data.get('new_estado')
    if not all([tablero_id, new_estado]):
        return Response({'error': 'tablero_id y new_estado son requeridos'}, status=400)
    updated = Ticket.objects.filter(tablero_id=tablero_id, id__in=ticket_ids).update(estado=new_estado)
    return Response({'updated': updated})

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def remove_member_view(request):
    tablero_id = request.data.get('tablero_id')
    usuario_id = request.data.get('usuario_id')
    if not all([tablero_id, usuario_id]):
        return Response({'error': 'tablero_id y usuario_id son requeridos'}, status=400)

    if not check_permiso(request.user, tablero_id, 'gestionar_usuarios'):
        return Response({'error': 'No tienes permisos para gestionar miembros en este tablero'}, status=403)

    try:
        tablero = Tablero.objects.get(pk=tablero_id)
        target_user = Usuario.objects.get(pk=usuario_id)
    except (Tablero.DoesNotExist, Usuario.DoesNotExist):
        return Response({'error': 'Tablero o usuario no encontrado'}, status=404)

    if tablero.creador_id == target_user.id or is_global_admin(target_user):
        return Response({'error': 'No se puede eliminar al creador del tablero o administrador del sistema'}, status=403)

    deleted, _ = TableroUsuario.objects.filter(tablero_id=tablero_id, usuario_id=usuario_id).delete()
    return Response({'deleted': deleted})


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def update_member_role_view(request):
    tablero_id = request.data.get('tablero_id')
    usuario_id = request.data.get('usuario_id')
    rol = request.data.get('rol')
    if not all([tablero_id, usuario_id, rol]):
        return Response({'error': 'tablero_id, usuario_id y rol son requeridos'}, status=400)

    if not check_permiso(request.user, tablero_id, 'gestionar_usuarios'):
        return Response({'error': 'No tienes permisos para gestionar roles en este tablero'}, status=403)

    try:
        tablero = Tablero.objects.get(pk=tablero_id)
        target_user = Usuario.objects.get(pk=usuario_id)
    except (Tablero.DoesNotExist, Usuario.DoesNotExist):
        return Response({'error': 'Tablero o usuario no encontrado'}, status=404)

    if tablero.creador_id == target_user.id or is_global_admin(target_user):
        return Response({'error': 'No se puede modificar el rol del creador del tablero o administrador del sistema'}, status=403)

    is_requester_creator_or_global = (tablero.creador_id == request.user.id) or request.user.is_superuser
    try:
        target_membership = TableroUsuario.objects.get(tablero_id=tablero_id, usuario_id=usuario_id)
        if target_membership.rol_en_tablero == 'Administrador' and not is_requester_creator_or_global:
            return Response({'error': 'Solo el creador del tablero o admin del sistema puede modificar el rol de un administrador'}, status=403)
    except TableroUsuario.DoesNotExist:
        pass

    obj, _ = TableroUsuario.objects.update_or_create(
        tablero_id=tablero_id, usuario_id=usuario_id,
        defaults={'rol_en_tablero': rol}
    )
    return Response({'updated': 1})


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def update_member_permisos_view(request):
    tablero_id = request.data.get('tablero_id')
    usuario_id = request.data.get('usuario_id')
    permisos = request.data.get('permisos')
    if not all([tablero_id, usuario_id]):
        return Response({'error': 'tablero_id y usuario_id son requeridos'}, status=400)

    if not check_permiso(request.user, tablero_id, 'gestionar_usuarios'):
        return Response({'error': 'No tienes permisos para gestionar permisos en este tablero'}, status=403)

    try:
        tablero = Tablero.objects.get(pk=tablero_id)
        target_user = Usuario.objects.get(pk=usuario_id)
    except (Tablero.DoesNotExist, Usuario.DoesNotExist):
        return Response({'error': 'Tablero o usuario no encontrado'}, status=404)

    if tablero.creador_id == target_user.id or is_global_admin(target_user):
        return Response({'error': 'No se pueden modificar los permisos del creador o admin del sistema'}, status=403)

    obj, _ = TableroUsuario.objects.update_or_create(
        tablero_id=tablero_id, usuario_id=usuario_id,
        defaults={'permisos': permisos}
    )
    return Response({'updated': 1})

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def mark_ticket_notifications_read_view(request):
    ticket_id = request.data.get('ticket_id')
    if not ticket_id:
        return Response({'error': 'ticket_id es requerido'}, status=400)
    updated = Notificacion.objects.filter(
        usuario=request.user, ticket_id=ticket_id, leida=False
    ).update(leida=True)
    return Response({'updated': updated})


@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def site_setting_view(request):
    config = SiteSetting.load()
    return Response(SiteSettingSerializer(config).data)


@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def wallpapers_grouped_view(request):
    groups = WallpaperGroup.objects.prefetch_related('wallpapers').order_by('orden', 'id')
    result = []
    for group in groups:
        wallpapers = group.wallpapers.filter(activo=True)
        if wallpapers.exists():
            result.append({
                'id': group.id,
                'nombre': group.nombre,
                'icono': group.icono,
                'orden': group.orden,
                'wallpapers': WallpaperThumbSerializer(wallpapers, many=True).data
            })
    return Response(result)
