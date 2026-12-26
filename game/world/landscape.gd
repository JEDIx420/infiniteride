extends Node3D
## Keep only a neighbourhood of scenery in memory. The generator has no
## knowledge of which of these roads the traveller has actually discovered.

const Roads := preload("res://game/world/roads.gd")
const RADIUS := 2
const GRID := 32
const STRIDE := GRID + 1
const STEP := Roads.SIZE / GRID
const HEDGE := 0
const TIMBER := 1
const BLOCK := 2
const ASPHALT := Color("454953")
const LATERITE := Color("bb865a")
const PAINT := Color("f9dda5")

var _roads: Roads
var _plots := {}
var _centre := Vector2i.MAX
var _noise := FastNoiseLite.new()
var _paint := StandardMaterial3D.new()
var _assets: Array[Mesh] = []
var _horizon: MeshInstance3D


class Plot extends Node3D:
	var lines: Array
	var halt: Dictionary
	var corner: Vector3
	var heights := PackedFloat32Array()
	var clearances := PackedFloat32Array()
	var instances := [[], [], []]

	func sample(field: PackedFloat32Array, pos: Vector3) -> float:
		var relative := (pos - corner) / STEP
		var x := clampi(floori(relative.x), 0, GRID - 1)
		var z := clampi(floori(relative.z), 0, GRID - 1)
		var i := z * STRIDE + x
		var u := clampf(relative.x - x, 0, 1)
		var v := clampf(relative.z - z, 0, 1)
		# Same diagonal as the terrain mesh.
		if u > v:
			return field[i] * (1 - u) + field[i + 1] * (u - v) + field[i + STRIDE + 1] * v
		return field[i] * (1 - v) + field[i + STRIDE] * (v - u) + field[i + STRIDE + 1] * u

	func add(kind: int, pos: Vector3, size: Vector3, colour: Color, yaw := 0.0) -> void:
		var basis := Basis(Vector3.UP, yaw).scaled_local(size)
		instances[kind].append([Transform3D(basis, pos), colour])

	func flush(assets: Array[Mesh]) -> void:
		for k in instances.size():
			var batch: Array = instances[k]
			if batch.is_empty():
				continue
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_colors = true
			mm.mesh = assets[k]
			mm.instance_count = batch.size()
			for i in batch.size():
				mm.set_instance_transform(i, batch[i][0])
				mm.set_instance_color(i, batch[i][1])
			var display := MultiMeshInstance3D.new()
			display.multimesh = mm
			add_child(display)
		instances.clear()


func setup(seed_value: int) -> void:
	for child in get_children():
		child.free()
	_plots.clear()
	_centre = Vector2i.MAX
	_roads = Roads.new(seed_value)
	_noise.seed = seed_value
	_noise.frequency = 0.008
	_noise.fractal_octaves = 2
	_paint.vertex_color_use_as_albedo = true
	_paint.vertex_color_is_srgb = true
	_paint.roughness = 1.0
	_paint.cull_mode = BaseMaterial3D.CULL_DISABLED
	var trunk := CylinderMesh.new()
	trunk.radial_segments = 6
	trunk.rings = 0
	trunk.top_radius = 0.27
	trunk.bottom_radius = 0.5
	trunk.height = 1.0
	_assets = [_crown(), trunk, BoxMesh.new()]
	for asset in _assets:
		asset.surface_set_material(0, _paint)
	_horizon = _mountains()
	add_child(_horizon)
	stream(Vector3.ZERO)


func stream(pos: Vector3) -> void:
	_horizon.position = Vector3(pos.x, 0, pos.z)
	var at := _roads.cell_at(pos)
	if at == _centre:
		return
	_centre = at
	for cell: Vector2i in _plots.keys():
		var dist := (cell - at).abs()
		if maxi(dist.x, dist.y) > RADIUS:
			_plots[cell].free()
			_plots.erase(cell)
	for z in range(-RADIUS, RADIUS + 1):
		for x in range(-RADIUS, RADIUS + 1):
			var cell := at + Vector2i(x, z)
			if not _plots.has(cell):
				var plot := _grow(cell)
				_plots[cell] = plot
				add_child(plot)


func road_distance(pos: Vector3) -> float:
	var at := _roads.cell_at(pos)
	if at != _centre:
		return _roads.road_distance(pos)
	var lines := []
	for x in range(-1, 2):
		for z in range(-1, 2):
			lines.append_array(_plots[at + Vector2i(x, z)].lines)
	return Roads.distance_to_paths(pos, lines)


func ground_height(pos: Vector3) -> float:
	var plot: Plot = _plots.get(_roads.cell_at(pos))
	return plot.sample(plot.heights, pos) if plot else 0.0


func active_stops() -> Array:
	var stops := []
	for plot: Plot in _plots.values():
		if not plot.halt.is_empty():
			stops.append(plot.halt)
	return stops


func chunk_count() -> int:
	return _plots.size()


func _grow(cell: Vector2i) -> Plot:
	var plot := Plot.new()
	plot.corner = _roads.origin(cell) - Vector3(80, 0, 80)
	plot.lines = _roads.paths(cell)
	plot.halt = _roads.stop(cell)
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(_paint)
	_ground(plot, cell, surface)
	_highway(plot, cell, surface)
	_vegetation(plot, cell, surface)
	var mesh_node := MeshInstance3D.new()
	mesh_node.mesh = surface.commit()
	plot.add_child(mesh_node)
	plot.flush(_assets)
	return plot


static func _triangle(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, tint: Color) -> void:
	surface.set_normal((c - a).cross(b - a).normalized())
	surface.set_color(tint)
	surface.add_vertex(a)
	surface.add_vertex(b)
	surface.add_vertex(c)


static func _quad(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3, tint: Color) -> void:
	_triangle(surface, a, b, c, tint)
	_triangle(surface, a, c, d, tint)


# Each edge advances monotonically on its long axis. Project each terrain
# row or column onto its crossing road once, instead of testing all segments
# for every blade of grass. Missing links end at the junction.
func _crossings(cell: Vector2i, corner: Vector3, east: bool) -> PackedFloat32Array:
	var axis := 0 if east else 2
	var out := PackedFloat32Array()
	var junction := _roads.junction(cell)
	var before := _roads.edge(cell - (Vector2i.RIGHT if east else Vector2i.DOWN), east)
	var after := _roads.edge(cell, east)
	for i in STRIDE:
		var along := corner[axis] + i * STEP
		var line := before if along < junction[axis] else after
		if line.is_empty():
			out.append(INF)
			continue
		var index := (along - line[0][axis]) / (line[-1][axis] - line[0][axis]) * Roads.STEPS
		var k := clampi(floori(index), 0, Roads.STEPS - 1)
		out.append(lerpf(line[k][2 - axis], line[k + 1][2 - axis], index - k))
	return out


func _ground(plot: Plot, cell: Vector2i, surface: SurfaceTool) -> void:
	var spines := _crossings(cell, plot.corner, false)
	var links := _crossings(cell, plot.corner, true)
	var pads: Array[Vector3] = []
	# A building on the outside of a bend can flatten a neighbouring
	# plot too. Both plots must use the same pads at the shared edge.
	for dx in range(-1, 2):
		for dz in range(-1, 1):
			var halt := _roads.stop(cell + Vector2i(dx, dz))
			if not halt.is_empty():
				var pad: Vector3 = halt.position + Vector3.FORWARD.rotated(Vector3.UP, halt.yaw) * 4
				if absf(pad.x - _roads.origin(cell).x) < Roads.SIZE * 0.5 + 34.0:
					pads.append(pad)
	var vertices := PackedVector3Array()
	for z in STRIDE:
		for x in STRIDE:
			var p := plot.corner + Vector3(x * STEP, 0, z * STEP)
			var clearance := minf(absf(spines[z] - p.x), absf(links[x] - p.z))
			for pad in pads:
				clearance = minf(clearance, p.distance_to(pad) - 4.0)
			var wild := smoothstep(13.0, 30.0, clearance)
			var hills := _noise.get_noise_2d(p.x, p.z)
			p.y = wild * (5.0 + hills * 15.0)
			plot.clearances.append(clearance)
			plot.heights.append(p.y)
			p.y -= 0.045
			vertices.append(p)
			if x and z:
				var i := z * STRIDE + x
				var meadow := Color("7f9a53").lerp(Color("d4b668"), clampf(0.36 + hills, 0, 1))
				_quad(surface, vertices[i - STRIDE - 1], vertices[i - STRIDE], p,
					vertices[i - 1], meadow)


func _highway(plot: Plot, cell: Vector2i, surface: SurfaceTool) -> void:
	var width := Roads.HALF_WIDTH
	for line_index in plot.lines.size():
		var east := line_index == 1
		var path: PackedVector3Array = plot.lines[line_index]
		var start_cross := east or _roads.has_east(cell) or _roads.has_east(cell + Vector2i.LEFT)
		var end_cross := east or _roads.has_east(cell + Vector2i.DOWN) or _roads.has_east(cell + Vector2i(-1, 1))
		var side := Vector3.FORWARD if east else Vector3.RIGHT
		for i in Roads.STEPS:
			var a := path[i]
			var b := path[i + 1]
			var next_side := side
			if i == Roads.STEPS - 1:
				next_side = Vector3.FORWARD if east else Vector3.RIGHT
			else:
				next_side = Vector3.UP.cross(path[i + 2] - a).normalized()
			var lift := Vector3.UP * (0.004 if east else 0.0)
			_quad(surface, a - side * 5 + lift - Vector3.UP * 0.025, a + side * 5 + lift - Vector3.UP * 0.025,
				b + next_side * 5 + lift - Vector3.UP * 0.025, b - next_side * 5 + lift - Vector3.UP * 0.025, LATERITE)
			_quad(surface, a - side * width + lift, a + side * width + lift,
				b + next_side * width + lift, b - next_side * width + lift, ASPHALT)
			var crossing := (i < 1 and start_cross) or (i >= Roads.STEPS - 1 and end_cross)
			if not crossing:
				lift += Vector3.UP * 0.014
				if i % 2 == 0:
					var dash := a.lerp(b, 0.55)
					_quad(surface, a - side * 0.075 + lift, a + side * 0.075 + lift,
						dash + side * 0.075 + lift, dash - side * 0.075 + lift, PAINT)
				for s in [-1.0, 1.0]:
					var offset: float = (width - 0.26) * s
					_quad(surface, a + side * (offset - 0.06) + lift, a + side * (offset + 0.06) + lift,
						b + next_side * (offset + 0.06) + lift, b + next_side * (offset - 0.06) + lift, PAINT)
					if i % 4 == 2:
						var peg: Vector3 = a + side * s * 4.85
						if plot.halt.is_empty() or peg.distance_to(plot.halt.position) > 9:
							plot.add(BLOCK, peg + Vector3.UP * 0.29, Vector3(0.16, 0.67, 0.16), Color("f6dbae"))
							plot.add(BLOCK, peg + Vector3.UP * 0.43, Vector3(0.17, 0.18, 0.17), Color("39414a"))
			side = next_side
	if not plot.halt.is_empty():
		var hinge: Vector3 = plot.halt.position - Vector3.UP * 0.017
		var facing := Vector3.BACK.rotated(Vector3.UP, plot.halt.yaw)
		var span := Vector3.UP.cross(facing)
		_quad(surface, hinge - span * 8 - facing * 9, hinge + span * 8 - facing * 9,
			hinge + span * 10 + facing * 6, hinge - span * 10 + facing * 6, Color("d1a575"))


func _crown() -> ArrayMesh:
	# One softly rounded hexagonal clump, reused for tea terraces, tree
	# crowns and rock outcrops at very different scales.
	var shape := SurfaceTool.new()
	shape.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 6:
		var a := Vector3.RIGHT.rotated(Vector3.UP, i * TAU / 6.0) * 0.5
		var b := Vector3.RIGHT.rotated(Vector3.UP, (i + 1) * TAU / 6.0) * 0.5
		var c := b * 0.68 + Vector3.UP * 0.36
		var d := a * 0.68 + Vector3.UP * 0.36
		_triangle(shape, Vector3.DOWN * 0.5, a, b, Color.WHITE)
		_quad(shape, b, a, d, c, Color.WHITE)
		_triangle(shape, c, d, Vector3.UP * 0.5, Color.WHITE)
	return shape.commit()


func _vegetation(plot: Plot, cell: Vector2i, surface: SurfaceTool) -> void:
	var rng := _roads.rng_for(cell, "garden")
	var tea := Color("426748").lerp(Color("81943f"), rng.randf())
	# Curved bands of tea, with walking paths between the bands.
	for row in 25:
		for col in 32:
			var p := plot.corner + Vector3(2.5 + col * 5, 0, 3 + row * 6.35)
			p.z += 2.7 * sin(0.055 * p.x + 0.21 * row)
			if plot.sample(plot.clearances, p) < 10.0:
				continue
			p.y = plot.sample(plot.heights, p) + 0.52
			var tilt := -0.14 * cos(0.055 * p.x + 0.21 * row)
			var tint := tea.lerp(Color("acb942"), rng.randf() * 0.35)
			plot.add(HEDGE, p, Vector3(6.6, 2.0, 3.7), tint, tilt)
	for i in 63:
		var p := plot.corner + Vector3(rng.randf() * Roads.SIZE, 0, rng.randf() * Roads.SIZE)
		var room := plot.sample(plot.clearances, p)
		if room < 7.8:
			continue
		p.y = plot.sample(plot.heights, p)
		if i < 17:
			var rock := Vector3(rng.randf_range(1.0, 3.8), rng.randf_range(1.0, 2.8), 2.1)
			plot.add(HEDGE, p, rock, Color("88735c"), rng.randf() * TAU)
		elif i < 27:
			_palm(plot, p, rng, surface)
		elif room > 12.0:
			var h := rng.randf_range(4.0, 11.0)
			plot.add(TIMBER, p + Vector3.UP * h * 0.43, Vector3(h * 0.078, h, h * 0.078), Color("634438"))
			var base := Color("255447").lerp(Color("577d47"), rng.randf())
			if rng.randf() < 0.1:
				base = Color("bc5833")
			for j in 4:
				var offset := Vector3(h * 0.25, h * (0.77 + j * 0.058), 0).rotated(Vector3.UP, j * 1.71)
				var size := Vector3(0.95, 0.47, 0.91) * h * rng.randf_range(0.8, 1.2)
				plot.add(HEDGE, p + offset, size, base.lightened(j * 0.035), rng.randf() * TAU)


func _palm(plot: Plot, p: Vector3, rng: RandomNumberGenerator, surface: SurfaceTool) -> void:
	var height := rng.randf_range(7, 15)
	var crown := p + Vector3.UP * height
	plot.add(TIMBER, p + Vector3.UP * (height * 0.5 - 0.15), Vector3(0.4, height + 0.4, 0.4), Color("705345"))
	var yaw := rng.randf() * TAU
	for i in 11:
		var axis := Vector3.RIGHT.rotated(Vector3.UP, yaw + i * 2.4)
		var length := rng.randf_range(2.6, 4.4)
		var rise := 0.1 + i * 0.17
		var bend := crown + axis * length * 0.5 + Vector3.UP * rise
		var tip := crown + axis * length + Vector3.UP * (rise - 1.3)
		var span := Vector3.UP.cross(axis) * 0.63
		var tint := Color("1c5944").lerp(Color("87a64d"), i / 12.0)
		_triangle(surface, crown, bend + span, bend - span, tint)
		_triangle(surface, bend - span, bend + span, tip, tint)


func _mountains() -> MeshInstance3D:
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	var haze := StandardMaterial3D.new()
	haze.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	haze.vertex_color_use_as_albedo = true
	haze.vertex_color_is_srgb = true
	haze.cull_mode = BaseMaterial3D.CULL_DISABLED
	haze.disable_fog = true
	surface.set_material(haze)
	var shades := [Color("83aaa8"), Color("a5beb9"), Color("c9cdbd")]
	for layer in 3:
		var radius := 420.0 + layer * 80.0
		var last := Vector3.ZERO
		for i in 257:
			var angle := TAU * (i % 256) / 256.0
			var p := Vector3(sin(angle), 0, -cos(angle)) * radius
			var crest := _noise.get_noise_2d(p.x + 1200 * layer, p.z)
			p.y = radius * (0.11 + layer * 0.05 + crest * 0.087 + 0.043 * sin(5 * angle + layer))
			if i > 0:
				_quad(surface, last, p, Vector3(p.x, -100, p.z), Vector3(last.x, -100, last.z), shades[layer])
			last = p
	var ring := MeshInstance3D.new()
	ring.mesh = surface.commit()
	ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return ring
