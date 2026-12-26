extends Node3D
## One reusable vertex-coloured mesh and one sign per stop. The local origin
## is the walk-up point on the roadside. Everything is built facing +Z.

const WOOD := Color("#83452e")
const TEAK := Color("#b76c3c")
const TILE := Color("#bc4933")
const RED := Color("#df543b")
const CREAM := Color("#ffe3ae")
const LIGHT := Color("#ffbd61")
const INK := Color("#233039")
const SEA := Color("#176765")
const CONCRETE := Color("#bba691")
const NAMES := {
	"cafe": "B-SIDE", "coffee": "KAAPI", "view": "BLUE GAP",
	"fuel": "MILE 9", "lodge": "CLOUD REST"
}

static var _models := {}
var _vertices := PackedVector3Array()
var _normals := PackedVector3Array()
var _colors := PackedColorArray()
var _indices := PackedInt32Array()
var _cube: Array
var _round: Array


static func footprint(kind: String) -> Rect2:
	match kind:
		"view": return Rect2(-5.25, -7.6, 10.5, 6.4)
		"fuel": return Rect2(-5.0, -7.5, 10.0, 5.6)
		"coffee": return Rect2(-3.3, -5.8, 6.6, 4.6)
		"lodge": return Rect2(-5.3, -7.8, 10.6, 6.6)
		_: return Rect2(-5.1, -7.6, 10.2, 6.4)


func setup(kind: String) -> void:
	if not _models.has(kind):
		_cube = BoxMesh.new().get_mesh_arrays()
		var drum := CylinderMesh.new()
		drum.radial_segments = 10
		drum.rings = 0
		drum.height = 1
		_round = drum.get_mesh_arrays()
		var board: Vector3
		match kind:
			"view": board = _lookout()
			"fuel": board = _pumps()
			"coffee": board = _kiosk()
			"lodge": board = _inn()
			_: board = _cafe()
		var width := 3.45 if kind == "coffee" else 4.8
		_box(board.x, board.y, board.z, width, 0.96, 0.14, CREAM)
		_box(board.x, board.y, board.z + 0.05, width - 0.1, 0.86, 0.1, SEA)
		_models[kind] = [_bake(), board]
	var building := MeshInstance3D.new()
	building.mesh = _models[kind][0]
	add_child(building)
	var sign := Label3D.new()
	sign.text = NAMES[kind]
	sign.position = _models[kind][1] + Vector3(0, 0, 0.12)
	sign.pixel_size = 0.0064 if kind == "lodge" else 0.0078
	sign.font_size = 100
	sign.outline_size = 0
	sign.modulate = CREAM
	sign.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	sign.visibility_range_end = 150.0
	add_child(sign)


func _cafe() -> Vector3:
	_box(0, 0.15, -4.4, 10.2, 0.3, 6.4, WOOD)
	_box(0, 0.32, -4.4, 10.2, 0.08, 6.4, TEAK)
	_box(0, 1.84, -5.65, 9.6, 3, 3.9, SEA)
	_box(0, 1.51, -3.65, 1.45, 2.3, 0.16, WOOD)
	_window(0, 1.85, -3.56, 1, 1.25)
	# Side shutters and window boxes face traffic approaching from either side.
	for side in [-1.0, 1.0]:
		_box(side * 4.8, 1.87, -5.68, 0.18, 1.52, 2.38, WOOD)
		_box(side * 4.86, 1.87, -5.68, 0.11, 1.31, 2.15, LIGHT)
		_box(side * 4.92, 2.18, -5.68, 0.09, 0.08, 2.32, WOOD)
		for z in [-6.04, -5.32]:
			_box(side * 4.92, 1.87, z, 0.09, 1.5, 0.08, WOOD)
		_box(side * 4.94, 1.04, -5.68, 0.37, 0.33, 2.4, TEAK)
		for i in range(7):
			var z := -6.63 + i * 0.31
			_cylinder(side * 5.0, 1.22, z, 0.16, 0.18, Color("477645"))
			_cylinder(side * 5.0, 1.34, z, 0.073, 0.085, RED if i % 2 else CREAM)
	_window(-2.75, 1.81, -3.66, 3.05, 1.62)
	_window(2.75, 1.81, -3.66, 3.05, 1.62)
	for x in [-4.8, -1.2, 1.2, 4.8]:
		_box(x, 1.84, -1.58, 0.17, 3, 0.17, WOOD)
		_box(x, 0.7, -1.58, 0.24, 0.7, 0.24, CREAM)
	_roof(0, 3.3, -4.55, 10.95, 7.1)
	# A string of bulbs over the open mic and a pair of stools at the counter.
	var previous := Vector3(-4.5, 3.1, -1.75)
	for i in range(19):
		var y := 3.1 - 0.42 * sin(PI * float(i % 9) / 9)
		var point := Vector3((i - 9) * 0.5, y, -1.75)
		if i > 0:
			var wire := point - previous
			_part(_cube, (point + previous) * 0.5, Vector3(wire.length(), 0.035, 0.04),
				INK, Basis(Vector3.BACK, atan2(wire.y, wire.x)))
		_cylinder(point.x, y - 0.1, point.z, 0.078, 0.17, CREAM)
		previous = point
	_box(2.9, 0.88, -2.96, 3.1, 1.04, 0.72, WOOD)
	_box(2.9, 1.42, -2.96, 3.35, 0.12, 0.86, CREAM)
	for x in [2.15, 3.65, -3.5]:
		_stool(x, -2.04)
	_box(-1.91, 0.77, -2.28, 0.59, 0.81, 0.52, INK)
	_box(-1.91, 0.76, -2.01, 0.47, 0.6, 0.05, WOOD)
	_cylinder(-2.72, 0.4, -1.8, 0.2, 0.08, INK)
	_cylinder(-2.72, 1.14, -1.8, 0.028, 1.47, INK)
	_box(-2.72, 1.89, -1.8, 0.11, 0.11, 0.31, INK)
	_box(-2.72, 1.89, -1.96, 0.14, 0.14, 0.14, CONCRETE)
	return Vector3(0, 3.51, -0.96)


func _lookout() -> Vector3:
	_box(0, 0.22, -4.4, 10.5, 0.44, 6.4, WOOD)
	for i in range(16):
		_box(0, 0.48, -1.4 - i * 0.4, 10.5, 0.08, 0.38, TEAK)
	for x in [-5.1, 5.1]:
		for z in [-1.54, -3, -4.5, -6, -7.45]:
			_box(x, 1.0, z, 0.13, 1.3, 0.13, WOOD)
		for y in [1.06, 1.6]:
			_box(x, y, -4.5, 0.16, 0.12, 6.08, WOOD)
	for y in [1.06, 1.6]:
		_box(0, y, -7.45, 10.25, 0.12, 0.16, WOOD)
	for x in [-3.35, -1.65, 0, 1.65, 3.35]:
		_box(x, 1.0, -7.45, 0.13, 1.3, 0.13, WOOD)
	for x in [-4.66, -0.84]:
		for z in [-2.22, -5.54]:
			_box(x, 1.92, z, 0.2, 2.84, 0.2, WOOD)
	_roof(-2.75, 3.32, -3.88, 4.96, 4.5)
	for x in [-4.1, -1.4]:
		_box(x, 0.74, -4.3, 0.15, 0.46, 0.55, WOOD)
	_box(-2.75, 1, -4.3, 3.1, 0.16, 0.64, TEAK)
	# Coin-operated binoculars at the far end of the deck.
	_cylinder(3.2, 1.25, -5.4, 0.096, 1.46, SEA)
	_box(3.2, 1.96, -5.4, 0.7, 0.34, 0.52, CREAM)
	for x in [3.03, 3.37]:
		_box(x, 1.96, -5.4, 0.21, 0.21, 0.87, INK)
	return Vector3(-2.75, 3.34, -1.59)


func _pumps() -> Vector3:
	_box(0, 0.09, -4.7, 10, 0.18, 5.6, CONCRETE)
	_box(0, 4.06, -4.7, 10.45, 0.36, 6.14, CREAM)
	_box(0, 4.27, -4.7, 10.49, 0.16, 6.18, RED)
	for x in [-3.9, 3.9]:
		_box(x, 2, -5.1, 0.43, 4, 0.43, SEA)
		_box(x, 0.62, -5.1, 0.58, 1.24, 0.58, WOOD)
	for x in [-2.15, 2.15]:
		_box(x, 0.26, -3.42, 2, 0.16, 1.55, CREAM)
		_box(x, 0.87, -3.42, 0.74, 1.08, 0.62, RED)
		_box(x, 1.74, -3.42, 0.82, 0.74, 0.7, CREAM)
		_box(x, 1.78, -3.06, 0.65, 0.32, 0.03, INK)
		_box(x, 1.78, -3.04, 0.49, 0.095, 0.03, LIGHT)
		_cylinder(x, 2.15, -3.42, 0.32, 0.12, RED)
		for dx in [0.43, 0.75]:
			_box(x + dx, 1.18, -3.42, 0.07, 1.17, 0.07, INK)
		for y in [0.6, 1.76]:
			_box(x + 0.59, y, -3.42, 0.35, 0.07, 0.07, INK)
	return Vector3(0, 4.17, -1.57)


func _kiosk() -> Vector3:
	_box(0, 0.12, -3.5, 6.6, 0.24, 4.6, CONCRETE)
	_box(0, 1.64, -4, 5.8, 2.8, 3.6, RED)
	_box(0, 1.94, -2.17, 4.86, 1.4, 0.16, INK)
	_box(0, 1.26, -1.89, 5.1, 0.15, 0.75, WOOD)
	for x in [-1.86, -1.55, -1.24]:
		_cylinder(x, 1.46, -1.8, 0.1, 0.26, CREAM)
	for x in [0.95, 1.73]:
		_cylinder(x, 1.64, -1.96, 0.21, 0.61, CONCRETE)
		_cylinder(x, 1.97, -1.96, 0.24, 0.1, INK)
	for i in range(15):
		var tint := CREAM if i % 2 == 0 else SEA
		_box((i - 7) * 0.42, 2.86, -1.61, 0.42, 0.09, 1.72, tint, 0.25)
		_box((i - 7) * 0.42, 2.52, -0.79, 0.42, 0.28, 0.08, tint)
	_box(0, 3.05, -4, 6.3, 0.16, 4.1, WOOD)
	return Vector3(0, 3.52, -2.02)


func _inn() -> Vector3:
	_box(0, 0.15, -4.5, 10.6, 0.3, 6.6, CONCRETE)
	_box(0, 3.21, -5.15, 10, 5.82, 5.3, CREAM)
	_box(0, 1.51, -2.45, 1.6, 2.42, 0.15, WOOD)
	_window(0, 4.8, -2.46, 1.52, 1.69)
	for x in [-3.37, -1.77, 1.77, 3.37]:
		for y in [1.77, 4.8]:
			_window(x, y, -2.46, 1.24, 1.64)
	_box(0, 3.14, -1.9, 10.57, 0.24, 1.65, TEAK)
	for i in range(33):
		_box((i - 16) * 0.31, 3.76, -1.24, 0.08, 1.03, 0.08, WOOD)
	_box(0, 4.25, -1.24, 10.45, 0.12, 0.12, WOOD)
	for x in [-4.92, -1.12, 1.12, 4.92]:
		_box(x, 3.17, -1.49, 0.22, 5.86, 0.22, WOOD)
	_roof(0, 6.09, -4.56, 11.28, 7.37)
	return Vector3(0, 3.31, -1.04)


func _roof(x: float, y: float, z: float, width: float, depth: float) -> void:
	var slope := 0.31
	var length := depth * 0.5 / cos(slope)
	var rise := depth * 0.5 * tan(slope)
	for side in [-1, 1]:
		var mid: float = z + side * depth * 0.25
		_box(x, y + rise * 0.5, mid, width, 0.21, length, TILE, side * slope)
		_box(x, y - 0.09, z + side * depth * 0.5, width, 0.18, 0.15, WOOD)
		var ribs := roundi(width * 2.8)
		for i in range(ribs):
			var dx := width * ((i + 0.5) / ribs - 0.5)
			_box(x + dx, y + rise * 0.5 + 0.12, mid, 0.09, 0.08, length, RED, side * slope)
	_box(x, y + rise + 0.12, z, width, 0.21, 0.32, RED)


func _window(x: float, y: float, z: float, w: float, h: float) -> void:
	_box(x, y, z, w, h, 0.12, WOOD)
	_box(x, y, z + 0.04, w - 0.2, h - 0.18, 0.1, LIGHT)
	_box(x, y, z + 0.1, 0.08, h, 0.06, WOOD)
	_box(x, y + 0.21, z + 0.1, w, 0.08, 0.06, WOOD)


func _stool(x: float, z: float) -> void:
	_cylinder(x, 0.42, z, 0.28, 0.09, INK)
	_cylinder(x, 0.72, z, 0.054, 0.64, INK)
	_cylinder(x, 1.04, z, 0.29, 0.12, RED)


func _box(x: float, y: float, z: float, w: float, h: float, d: float, tint: Color, angle := 0.0) -> void:
	_part(_cube, Vector3(x, y, z), Vector3(w, h, d), tint, Basis(Vector3.RIGHT, angle))


func _cylinder(x: float, y: float, z: float, radius: float, h: float, tint: Color) -> void:
	_part(_round, Vector3(x, y, z), Vector3(2 * radius, h, 2 * radius), tint, Basis.IDENTITY)


func _part(shape: Array, center: Vector3, size: Vector3, tint: Color, rotation_basis: Basis) -> void:
	var offset := _vertices.size()
	var points: PackedVector3Array = shape[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = shape[Mesh.ARRAY_NORMAL]
	for i in range(points.size()):
		_vertices.append(center + rotation_basis * (points[i] * size))
		_normals.append(rotation_basis * normals[i])
		_colors.append(tint)
	for index in shape[Mesh.ARRAY_INDEX]:
		_indices.append(index + offset)


func _bake() -> ArrayMesh:
	var data := []
	data.resize(Mesh.ARRAY_MAX)
	data[Mesh.ARRAY_VERTEX] = _vertices
	data[Mesh.ARRAY_NORMAL] = _normals
	data[Mesh.ARRAY_COLOR] = _colors
	data[Mesh.ARRAY_INDEX] = _indices
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.vertex_color_is_srgb = true
	var result := ArrayMesh.new()
	result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, data)
	result.surface_set_material(0, material)
	return result
