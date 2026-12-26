extends RefCounted
## World-space coordinates are in metres. Every junction owns its south edge
## and, sometimes, an east edge. Ownership never depends on travel direction.

const SIZE := 160.0
const HALF_WIDTH := 3.6
const STEPS := 32
const KINDS := ["fuel", "coffee", "view", "lodge", "cafe"]

var world_seed: int


func _init(seed_value: int) -> void:
	world_seed = seed_value


func rng_for(cell: Vector2i, channel: String) -> RandomNumberGenerator:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash([world_seed, cell, channel])
	return rng


func cell_at(pos: Vector3) -> Vector2i:
	return Vector2i(floori(pos.x / SIZE + 0.5), floori(pos.z / SIZE + 1.0))


func origin(cell: Vector2i) -> Vector3:
	return Vector3(cell.x * SIZE, 0, (cell.y - 0.5) * SIZE)


func junction(cell: Vector2i) -> Vector3:
	if cell == Vector2i.ZERO or cell == Vector2i.DOWN:
		return origin(cell)
	var rng := rng_for(cell, "junction")
	return origin(cell) + Vector3(rng.randf_range(-24, 24), 0, rng.randf_range(-24, 24))


func has_east(cell: Vector2i) -> bool:
	# Keep at least one link per three rows across each pair of valleys.
	if cell == Vector2i.LEFT or cell == Vector2i.ZERO:
		return true
	return posmod(cell.y + cell.x, 3) == 0 or rng_for(cell, "link").randf() < 0.36


func edge(cell: Vector2i, east: bool) -> PackedVector3Array:
	var points := PackedVector3Array()
	if east and not has_east(cell):
		return points
	var a := junction(cell)
	var b := junction(cell + (Vector2i.RIGHT if east else Vector2i.DOWN))
	var bend := rng_for(cell, "east" if east else "south").randf_range(-21, 21)
	points.resize(STEPS + 1)
	for i in STEPS + 1:
		var t := float(i) / STEPS
		# Linear progress down the valley, smooth across it. The transverse
		# derivative is zero at both ends, so opposite segments align.
		var p := a.lerp(b, t)
		var across := t * t * (3.0 - 2.0 * t)
		var offset := bend * pow(4.0 * t * (1.0 - t), 2)
		if east:
			p.z = lerpf(a.z, b.z, across) + offset
		elif cell == Vector2i.ZERO:
			p.x = 2.8 * pow(sin(t * TAU), 2)
		else:
			p.x = lerpf(a.x, b.x, across) + offset
		points[i] = p
	points[0] = a
	points[STEPS] = b
	return points


func paths(cell: Vector2i) -> Array:
	var result := [edge(cell, false)]
	if has_east(cell):
		result.append(edge(cell, true))
	return result


func stop(cell: Vector2i) -> Dictionary:
	var rng := rng_for(cell, "stop")
	var first := cell == Vector2i.ZERO
	if not first and rng.randf() > 0.55:
		return {}
	var spine := edge(cell, false)
	var i := 10 if first else rng.randi_range(11, 21)
	var direction := (spine[i + 1] - spine[i - 1]).normalized()
	var front := Vector3(direction.z, 0, -direction.x)
	if not first and rng.randf() < 0.5:
		front *= -1.0
	return {
		"id": "%d:%d:%d" % [world_seed, cell.x, cell.y],
		"position": spine[i] - front * 8.0,
		"yaw": atan2(front.x, front.z),
		"kind": "cafe" if first else KINDS[rng.randi_range(0, KINDS.size() - 1)],
	}


static func distance_to_paths(pos: Vector3, lines: Array) -> float:
	var flat := Vector3(pos.x, 0, pos.z)
	var best := INF
	for line: PackedVector3Array in lines:
		for i in line.size() - 1:
			var foot := Geometry3D.get_closest_point_to_segment(flat, line[i], line[i + 1])
			best = minf(best, flat.distance_squared_to(foot))
	return sqrt(best)


func road_distance(pos: Vector3) -> float:
	var cell := cell_at(pos)
	var lines := []
	for x in range(-1, 2):
		for z in range(-1, 2):
			lines.append_array(paths(cell + Vector2i(x, z)))
	return distance_to_paths(pos, lines)
