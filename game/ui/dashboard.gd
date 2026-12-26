extends Control
## All instrument and viewfinder marks are on one layer so photos can omit it.

const Stops := preload("res://game/art/stop.gd")
const Journal := preload("res://game/world/journal.gd")
const INK := Color("122e34")
const SMOKE := Color("0e252bea")
const IVORY := Color("fff3d8")
const GOLD := Color("ffc063")
const MIST := Color("acccc6")
const RANGE := 105.0
const NOTES := {
	"cafe": "A microphone waits under the eaves.",
	"fuel": "The last pump before the bend.",
	"lodge": "A room with a valley view.",
	"coffee": "Filter coffee in a steel tumbler.",
	"view": "A good place to unpack the camera.",
}

var trip
var _message := ""
var _until := 0


func setup(ride) -> void:
	trip = ride
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func note(message: String) -> void:
	_message = message
	_until = Time.get_ticks_msec() + 2200
	queue_redraw()


func _text(at: Vector2, caption: String, height := 16, tint := IVORY) -> void:
	draw_string(ThemeDB.fallback_font, at, caption, HORIZONTAL_ALIGNMENT_LEFT, -1, height, tint)


func _strip(x: float, y: float, caption: String, tint := IVORY) -> void:
	var width := ThemeDB.fallback_font.get_string_size(caption, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x
	if x < 0:
		x = size.x - width - 64
	draw_rect(Rect2(x, y, width + 32, 40), SMOKE)
	_text(Vector2(x + 16, y + 26), caption, 16, tint)


func _draw() -> void:
	if not is_instance_valid(trip):
		return
	if trip.map_open:
		_map()
		return
	if trip.lens:
		_viewfinder()
	else:
		_cockpit()
	if Time.get_ticks_msec() < _until:
		_strip(32, 84, _message, GOLD)


func _cockpit() -> void:
	var closest := {}
	var radius := Journal.SIGHT
	for place in trip.stops:
		var d: float = trip.here().distance_to(place.position)
		if d <= radius:
			closest = place
			radius = d
	if closest.is_empty():
		_strip(32, 32, "M O N S O O N    M I L E S     /     %.2f km" % (trip.journal.distance / 1000.0))
	else:
		_strip(32, 32, Stops.NAMES[closest.kind] + "     /     " + NOTES[closest.kind], GOLD)
	_strip(-1, 32, "M    Local map")
	var y := size.y - 72
	if trip.walking:
		var distance: float = trip.bike.distance_to(trip.walker)
		_strip(32, y, "W S    Walk      A D    Turn      Shift    Jog      C    Camera")
		if distance <= trip.REMOUNT:
			_strip(-1, y, "E    Ride", GOLD)
		else:
			_strip(-1, y, "Bike    %d m" % roundi(distance), GOLD)
	else:
		var action := "E    Park & walk" if absf(trip.speed) < trip.PARK_SPEED else "Space    Brake"
		_strip(32, y, "W S    Ride / back up      A D    Steer      " + action)
		var reverse := "R    " if trip.speed < 0 else ""
		_strip(-1, y, "%s%02d    km/h" % [reverse, roundi(absf(trip.speed) * 3.6)], GOLD)


func _viewfinder() -> void:
	for x in [0.0, 1.0]:
		for y in [0.0, 1.0]:
			var corner := Vector2(x, y) * (size - Vector2(200, 170)) + Vector2(100, 85)
			draw_line(corner, corner + Vector2(34 * (1 - 2 * x), 0), IVORY, 2)
			draw_line(corner, corner + Vector2(0, 34 * (1 - 2 * y)), IVORY, 2)
	draw_arc(size * 0.5, 6, 0, TAU, 32, IVORY, 1.5, true)
	_strip(32, size.y - 68, "W A S D    Frame      Wheel    Zoom      Space    Shoot      C    Return")
	_strip(-1, size.y - 68, "%d°   FOV" % roundi(trip.zoom), GOLD)


func _map() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color("08191eea"))
	var center := size * 0.5
	var radius := minf(size.y * 0.36, 320.0)
	draw_circle(center, radius, INK)
	for i in range(1, 4):
		draw_arc(center, radius * i / 3.0, 0, TAU, 128, Color("365055"), 1.2, true)
	_text(center + Vector2(-6, -radius - 16), "N", 16, GOLD)
	var p: Vector3 = trip.here()
	var origin := Vector2(p.x, p.z)
	var scale_factor := radius / RANGE
	var cell := Journal.cell(p)
	var steps := ceili(RANGE / Journal.STEP)
	for x in range(-steps, steps + 1):
		for z in range(-steps, steps + 1):
			var key := cell + Vector2i(x, z)
			var off := Vector2(key) * Journal.STEP - origin
			if off.length() < RANGE - 3 and trip.journal.explored.has(key):
				draw_circle(center + off * scale_factor, Journal.STEP * scale_factor * 0.78, Color("426f69"))
	# Only draw a road segment whose ends and midpoint were discovered.
	var base: Vector2i = trip.roads.cell_at(p)
	for x in range(-2, 3):
		for z in range(-2, 3):
			for path in trip.roads.paths(base + Vector2i(x, z)):
				_draw_path(path, origin, center, scale_factor)
	for place in trip.stops:
		if not trip.journal.places.has(place.id):
			continue
		var offset := Vector2(place.position.x, place.position.z) - origin
		if offset.length() < RANGE:
			var mark := center + offset * scale_factor
			draw_circle(mark, 6, GOLD)
			_text(mark + Vector2(11, -8), Stops.NAMES[place.kind], 14, GOLD)
	if trip.walking:
		var to_bike := Vector2(trip.bike.x, trip.bike.z) - origin
		var parked := center + to_bike.limit_length(RANGE - 4.0) * scale_factor
		draw_arc(parked, 8, 0, TAU, 32, IVORY, 2, true)
		_text(parked + Vector2(10, 21), "Bike   %d m" % roundi(to_bike.length()), 14)
	var yaw: float = trip.facing if trip.walking else trip.heading
	var arrow := PackedVector2Array()
	for point in [Vector2(0, -13), Vector2(9, 10), Vector2(0, 6), Vector2(-9, 10)]:
		arrow.append(center + point.rotated(-yaw))
	draw_colored_polygon(arrow, IVORY)
	_text(Vector2(48, 69), "FIELD NOTES", 18, GOLD)
	_text(Vector2(48, 114), "Monsoon Miles", 30)
	_text(Vector2(48, 156), "%.2f km ridden" % (trip.journal.distance / 1000.0), 17, MIST)
	_text(Vector2(48, 186), "%d places seen" % trip.journal.places.size(), 17, MIST)
	_text(Vector2(48, size.y - 76), "105 m radius   /   North up", 16, MIST)
	_text(Vector2(48, size.y - 48), "Only places you pass appear here.", 16, MIST)
	_strip(-1, 32, "M    Return")


func _draw_path(line: PackedVector3Array, origin: Vector2, center: Vector2, factor: float) -> void:
	for i in range(1, line.size()):
		var a := line[i - 1]
		var b := line[i]
		var start := Vector2(a.x, a.z) - origin
		var end := Vector2(b.x, b.z) - origin
		if maxf(start.length(), end.length()) >= RANGE:
			continue
		if trip.journal.knows(a) and trip.journal.knows(b) and trip.journal.knows(a.lerp(b, 0.5)):
			draw_line(center + start * factor, center + end * factor, IVORY, 4.0, true)
