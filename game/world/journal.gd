extends RefCounted
## Personal observations. No query or prefetch of the landscape can change this.
## A 5 m grid bounds the work of drawing a local map even after a long trip.

const STEP := 5.0
const SIGHT := 18.0
const VERSION := 1
const FILE := "user://ride-v1.save"

var explored := {}
var places := {}
var distance := 0.0
var _previous := Vector2.INF


static func cell(p: Vector3) -> Vector2i:
	return Vector2i(roundi(p.x / STEP), roundi(p.z / STEP))


func knows(p: Vector3) -> bool:
	return explored.has(cell(p))


func observe(p: Vector3, nearby: Array) -> void:
	# A last step of less than a metre can still cross a doorstep.
	for stop in nearby:
		if p.distance_to(stop.position) <= SIGHT:
			places[stop.id] = true
	var here := Vector2(p.x, p.z)
	if here.distance_squared_to(_previous) < 1.0:
		return
	_previous = here
	var focus := cell(p)
	var radius := ceili(SIGHT / STEP)
	for z in range(-radius, radius + 1):
		for x in range(-radius, radius + 1):
			var at := focus + Vector2i(x, z)
			if (Vector2(at) * STEP).distance_squared_to(here) <= SIGHT * SIGHT:
				explored[at] = true


func save_trip(world_seed: int, bike: Vector3, heading: float, path := FILE) -> Error:
	var file := FileAccess.open(path + ".tmp", FileAccess.WRITE)
	if file == null:
		return FileAccess.get_open_error()
	file.store_var({
		"version": VERSION, "world_seed": world_seed, "bike": bike, "heading": heading,
		"explored": explored, "places": places, "distance": distance
	})
	var error := file.get_error()
	file.close()
	if error != OK:
		return error
	return DirAccess.rename_absolute(ProjectSettings.globalize_path(path + ".tmp"),
			ProjectSettings.globalize_path(path))


func load_trip(world_seed: int, path := FILE) -> Dictionary:
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return {}
	var data = file.get_var(false)
	if not data is Dictionary or data.get("version") != VERSION or data.get("world_seed") != world_seed:
		return {}
	if not data.get("bike") is Vector3 or not data.get("heading") is float:
		return {}
	if not data.bike.is_finite() or not is_finite(data.heading):
		return {}
	if not data.get("explored") is Dictionary or not data.get("places") is Dictionary:
		return {}
	if not data.get("distance") is float or not is_finite(data.distance):
		return {}
	explored = data.explored
	places = data.places
	distance = data.distance
	_previous = Vector2.INF
	return {"bike": data.bike, "heading": data.heading}
