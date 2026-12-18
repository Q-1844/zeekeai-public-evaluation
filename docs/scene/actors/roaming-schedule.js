// A new outing is planned only when the previous one has returned to its
// starting stance. Actor and action clocks remain monotonic across tours.
export function roamingSchedule(build, initialSeed, arity=1) {
  let seed=initialSeed>>>0, origin=0, cycle=0, tour=build(seed);
  return {
    get duration(){return tour.duration;},
    get route(){return tour.route;},
    get origin(){return origin;},
    sample(time,...args){
      // Normally at most one iteration; also supports deterministic seeking
      // in the development viewer without retaining all past itineraries.
      if(time<origin){seed=initialSeed>>>0;origin=0;cycle=0;tour=build(seed);}
      while(time>=origin+tour.duration){
        origin+=tour.duration;cycle++;
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        tour=build(seed);
      }
      while(args.length<arity)args.push(undefined);
      return tour.sample(time,...args,origin,cycle);
    }
  };
}
