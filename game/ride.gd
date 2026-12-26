extends Node3D
## Entry point for the ride / walk / photograph study. Metres, radians, -Z north.

const Landscape := preload("res://game/world/landscape.gd")
const Roads := preload("res://game/world/roads.gd")
const Journal := preload("res://game/world/journal.gd")
const Morning := preload("res://game/world/morning.gd")
const Stop := preload("res://game/art/stop.gd")
const Rider := preload("res://game/art/rider.gd")
const Dashboard := preload("res://game/ui/dashboard.gd")
const WORLD_SEED := 247
const REMOUNT := 2.8
const PARK_SPEED := 0.6

var land := Landscape.new()
var roads := Roads.new(WORLD_SEED)
var journal := Journal.new()
var actor := Rider.new()
var camera := Camera3D.new()
var hud := Dashboard.new()
var bike := Vector3(-1.2, 0, 0)
var heading := 0.0
var speed := 0.0
var lean := 0.0
var walking := false
var walker := Vector3.ZERO
var facing := 0.0
var stride := 0.0
var lens := false
var pitch := 0.0
var zoom := 46.0
var map_open := false
var stops: Array = []
var buildings := {}
var _last_cell := Vector2i.MAX
var _capturing := false
var _save_timer := 0.0
var _camera_yaw := 0.0
var persist := true


func _ready() -> void:
	Morning.illuminate(self)
	add_child(land)
	land.setup(WORLD_SEED)
	if persist:
		var saved := journal.load_trip(WORLD_SEED)
		bike = saved.get("bike", bike)
		heading = saved.get("heading", 0.0)
	_camera_yaw = heading
	_stream()
	add_child(actor)
	actor.setup()
	camera.far = 850
	camera.near = 0.08
	add_child(camera)
	camera.current = true
	add_child(hud)
	hud.setup(self)
	_present(0.0)


func here() -> Vector3:
	return walker if walking else bike


func _stream() -> void:
	var p := here()
	land.stream(p)
	var at := roads.cell_at(p)
	if at != _last_cell:
		_last_cell = at
		stops = land.active_stops()
		var keep := {}
		for stop in stops:
			keep[stop.id] = true
			if buildings.has(stop.id):
				continue
			var building := Stop.new()
			building.setup(stop.kind)
			building.position = stop.position
			building.rotation.y = stop.yaw
			add_child(building)
			buildings[stop.id] = building
		for id in buildings.keys():
			if not keep.has(id):
				buildings[id].queue_free()
				buildings.erase(id)
	journal.observe(p, stops)


func _blocked(p: Vector3, margin: float) -> bool:
	for stop in stops:
		var local: Vector3 = (p - stop.position).rotated(Vector3.UP, -stop.yaw)
		if Stop.footprint(stop.kind).grow(margin).has_point(Vector2(local.x, local.z)):
			return true
	return false


func _ground(p: Vector3) -> Vector3:
	p.y = land.ground_height(p)
	return p


func mount_or_park() -> void:
	if map_open or lens:
		return
	if walking:
		if walker.distance_to(bike) > REMOUNT:
			hud.note("Walk back to the motorcycle")
			return
		walking = false
		_camera_yaw = heading
		stride = 0.0
		return
	if absf(speed) > PARK_SPEED:
		hud.note("Slow to a stop first")
		return
	for side in [Vector3.LEFT, Vector3.RIGHT, Vector3.BACK, Vector3.FORWARD]:
		var candidate := _ground(bike + side.rotated(Vector3.UP, heading) * 1.45)
		if not _blocked(candidate, 0.3):
			speed = 0.0
			lean = 0.0
			walker = candidate
			facing = heading
			walking = true
			_save()
			return
	hud.note("Find a little more room to park")


func drive(throttle: float, turn: float, braking: bool, delta: float) -> void:
	var on_road := land.road_distance(bike) <= Roads.HALF_WIDTH + 0.7
	var limit := 24.0 if on_road else 5.5
	var goal := throttle * (limit if throttle > 0 else 2.5)
	var rate := 6.5 if throttle != 0 else 2.8
	if speed * throttle < 0 or absf(speed) > limit:
		rate = 10.0
	speed = move_toward(speed, 0.0 if braking else goal, (16.0 if braking else rate) * delta)
	var steering := turn * clampf(speed / 2.2, -1.0, 1.0)
	heading = wrapf(heading + steering * delta * lerpf(1.85, 0.76, absf(speed) / 24.0), -PI, PI)
	lean = lerpf(lean, turn * minf(absf(speed) * 0.035, 0.46), 1.0 - exp(-6.0 * delta))
	var next := bike + Vector3.FORWARD.rotated(Vector3.UP, heading) * speed * delta
	if _blocked(next, 0.92):
		speed = 0.0
	else:
		bike = _ground(next)
		journal.distance += absf(speed) * delta


func walk(forward: float, turn: float, brisk: bool, delta: float) -> void:
	facing = wrapf(facing + turn * delta * 2.25, -PI, PI)
	stride = forward * (4.6 if brisk else 2.15)
	var next := _ground(walker + Vector3.FORWARD.rotated(Vector3.UP, facing) * stride * delta)
	if _blocked(next, 0.3) or next.distance_to(bike) < 0.65:
		stride = 0.0
	else:
		walker = next


func _physics_process(delta: float) -> void:
	if map_open or _capturing:
		return
	var forward := _axis(KEY_W, KEY_S, KEY_UP, KEY_DOWN)
	var turn := _axis(KEY_A, KEY_D, KEY_LEFT, KEY_RIGHT)
	if lens:
		facing += turn * delta * 1.25
		pitch = clampf(pitch + forward * delta * 0.86, -1.2, 1.2)
	elif walking:
		walk(forward, turn, Input.is_key_pressed(KEY_SHIFT), delta)
	else:
		drive(forward, turn, Input.is_key_pressed(KEY_SPACE), delta)
	_stream()
	_present(delta)
	_save_timer += delta
	if _save_timer > 15.0:
		_save()


func _axis(positive: Key, negative: Key, alternate: Key, opposite: Key) -> float:
	return (float(Input.is_key_pressed(positive) or Input.is_key_pressed(alternate))
			- float(Input.is_key_pressed(negative) or Input.is_key_pressed(opposite)))


func _present(delta: float) -> void:
	actor.pose(bike, heading, lean, speed, walker, facing, not walking, stride, delta)
	if lens:
		camera.position = walker + Vector3.UP * 1.64
		camera.rotation = Vector3(pitch, facing, 0)
		camera.fov = zoom
	else:
		var target := facing if walking else heading
		_camera_yaw = lerp_angle(_camera_yaw, target, 1.0 - exp(-10.0 * delta))
		var back := Vector3.BACK.rotated(Vector3.UP, _camera_yaw)
		var reach := 3.8 if walking else 5.2 + absf(speed) * 0.046
		# Pull in if a shop would sit between the player and the camera.
		for i in range(1, 13):
			var fraction := i / 12.0
			if _blocked(here() + back * reach * fraction, 0.14):
				reach = maxf(0.65, reach * (i - 1) / 12.0)
				break
		camera.position = here() + back * reach + Vector3.UP * (2.1 if walking else 2.35)
		camera.position.y = maxf(camera.position.y, land.ground_height(camera.position) + 0.65)
		camera.look_at(here() + Vector3.UP * 1.12 - back * (1.6 if walking else 3.5))
		camera.fov = 54.0 if walking else 56.0 + absf(speed) * 0.25
	hud.queue_redraw()


func _unhandled_input(event: InputEvent) -> void:
	if _capturing:
		return
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_M:
				if not lens:
					map_open = not map_open
			KEY_E:
				mount_or_park()
			KEY_C:
				if walking and not map_open:
					_set_lens(not lens)
				elif not map_open:
					hud.note("Park and walk to use the camera")
			KEY_ESCAPE:
				_set_lens(false)
				map_open = false
			KEY_SPACE, KEY_ENTER:
				if lens:
					_shutter()
		hud.queue_redraw()
	elif event is InputEventMouseMotion and walking and not map_open:
		if event.button_mask & MOUSE_BUTTON_MASK_RIGHT:
			facing -= event.relative.x * 0.004
			if lens:
				pitch = clampf(pitch - event.relative.y * 0.004, -1.2, 1.2)
	elif event is InputEventMouseButton and lens and event.pressed:
		match event.button_index:
			MOUSE_BUTTON_LEFT: _shutter()
			MOUSE_BUTTON_WHEEL_UP: zoom = maxf(22, zoom - 3)
			MOUSE_BUTTON_WHEEL_DOWN: zoom = minf(74, zoom + 3)


func _set_lens(enabled: bool) -> void:
	lens = enabled
	pitch = 0.0
	stride = 0.0
	_camera_yaw = facing if walking else heading
	actor.show_traveller(not lens)
	_present(0.0)


func _shutter() -> void:
	if DisplayServer.get_name() == "headless":
		return
	_capturing = true
	hud.hide()
	await RenderingServer.frame_post_draw
	var folder := ProjectSettings.globalize_path("user://photos")
	var err := DirAccess.make_dir_recursive_absolute(folder)
	if err == OK:
		var image := get_viewport().get_texture().get_image()
		var filename := "ride-%d-%d.png" % [int(Time.get_unix_time_from_system()), Time.get_ticks_msec()]
		err = image.save_png(folder.path_join(filename))
	hud.show()
	hud.note("Saved to user://photos" if err == OK else "Could not save this photo")
	_capturing = false


func _save() -> void:
	_save_timer = 0.0
	if persist and journal.save_trip(WORLD_SEED, bike, heading) != OK:
		hud.note("Could not save this ride")


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST and is_node_ready():
		_save()
