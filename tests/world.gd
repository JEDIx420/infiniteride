extends SceneTree
## godot --headless --path . --script res://tests/world.gd

const Roads := preload("res://game/world/roads.gd")
const Landscape := preload("res://game/world/landscape.gd")
const Stop := preload("res://game/art/stop.gd")
const SEED := 806
var failures := 0


func _initialize() -> void:
	# GDScript can unwind a single test on runtime error. Require completion.
	_check(_test_roads(), "Road checks aborted")
	_check(_test_stops(), "Building checks aborted")
	_check(_test_streaming(), "Streaming checks aborted")
	print("World checks passed" if failures == 0 else "%d world checks failed" % failures)
	quit(0 if failures == 0 else 1)


func _check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		push_error(message)


func _test_roads() -> bool:
	var roads := Roads.new(SEED)
	var cafe := roads.stop(Vector2i.ZERO)
	_check(cafe.get("kind") == "cafe" and cafe.position.z < 0 and cafe.position.length() < 45,
		"The first cafe should be ahead of spawn within 45 metres")
	_check(roads.road_distance(Vector3.ZERO) < 0.01, "Spawn must be on the road")
	var outbound := {}
	for x in range(-3, 4):
		for z in range(-3, 4):
			var cell := Vector2i(x, z)
			var lines := roads.paths(cell)
			var halt := roads.stop(cell)
			outbound[cell] = [lines, halt]
			_check(roads.has_east(cell) or roads.has_east(cell + Vector2i.DOWN)
				or roads.has_east(cell + 2 * Vector2i.DOWN), "No east link near %s" % cell)
			_check(lines.size() == 1 + int(roads.has_east(cell)), "Missing path at %s" % cell)
			for i in lines.size():
				var next := cell + (Vector2i.DOWN if i == 0 else Vector2i.RIGHT)
				_check(lines[i][0] == roads.junction(cell) and lines[i][-1] == roads.paths(next)[0][0],
					"Disconnected path from %s to %s" % [cell, next])
			if not halt.is_empty():
				var front := Vector3.BACK.rotated(Vector3.UP, halt.yaw)
				var offset := roads.road_distance(halt.position)
				_check(offset > Roads.HALF_WIDTH and offset < 10, "Bad setback at %s" % cell)
				_check(roads.road_distance(halt.position + front * offset) < 0.1,
					"Entrance faces away from the road at %s" % cell)

	var cells := outbound.keys()
	cells.reverse()
	var returning := Roads.new(SEED)
	var other := Roads.new(SEED + 1)
	var changed := false
	for cell in cells:
		_check(outbound[cell] == [returning.paths(cell), returning.stop(cell)],
			"Generation depends on visit order at %s" % cell)
		changed = changed or outbound[cell][0] != other.paths(cell)
	_check(changed, "Changing the seed did not change the roads")
	return true


func _test_stops() -> bool:
	for kind in ["cafe", "view", "fuel", "coffee", "lodge"]:
		var area := Stop.footprint(kind)
		_check(area.has_area() and area.end.y < 0, "%s blocks its own entrance" % kind)
		var stop := Stop.new()
		stop.setup(kind)
		var meshes := stop.find_children("*", "MeshInstance3D", false, false)
		_check(not meshes.is_empty() and meshes[0].get_aabb().has_volume(), "Empty stop %s" % kind)
		stop.free()
	return true


func _test_streaming() -> bool:
	var terrain := Landscape.new()
	root.add_child(terrain)
	terrain.setup(SEED)
	var roads := Roads.new(SEED)
	var start := terrain.active_stops()
	var cafe := roads.stop(Vector2i.ZERO)
	var node_count := terrain.get_child_count()
	_check(start.has(cafe), "Missing cafe in the initial window")
	_check(is_zero_approx(terrain.ground_height(cafe.position)), "Cafe must have level access")
	var samples := {}
	for x in [-63, -24, 0, 34, 67]:
		var p := Vector3(x, 0, -38.25)
		samples[p] = terrain.ground_height(p)
		_check(is_finite(samples[p]), "Invalid elevation at %s" % p)
	_check(samples.values().max() > samples.values().min(), "No variation in terrain heights")
	for i in [1, 2, 3, 4, 5, 6, 21, -13, 0]:
		var pos := Vector3(i, 0, -i) * Roads.SIZE
		terrain.stream(pos)
		_check(terrain.chunk_count() == 25, "Expected a 5x5 window near %s" % pos)
		_check(terrain.get_child_count() == node_count, "Chunk nodes accumulated near %s" % pos)
		if abs(i) > 4:
			_check(not terrain.active_stops().has(cafe), "Distant cafe still loaded near %s" % pos)
		_check(is_equal_approx(terrain.road_distance(pos), roads.road_distance(pos)),
			"Streamed roads disagree with generator near %s" % pos)
	var revisited := terrain.active_stops()
	_check(start.size() == revisited.size() and start.all(func(s): return revisited.has(s)),
		"Stops changed after revisiting spawn")
	for p in samples:
		_check(is_equal_approx(samples[p], terrain.ground_height(p)), "Terrain changed at %s" % p)
	terrain.free()
	return true
