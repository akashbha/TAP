const GENERIC_ARTS=new Set(['','/assets/course-data.webp','/assets/course-communication.webp','/assets/course-problem.webp']);

const TRACK_ART_BY_TITLE={
 'Docker Foundations':'/assets/course-docker-foundations.svg',
 'Docker Swarm & Registries':'/assets/course-docker-swarm.svg',
 'Kubernetes Essentials':'/assets/course-kubernetes.svg',
 'Docker Security & Advanced Topics':'/assets/course-docker-security.svg',
 'SQL & Databases':'/assets/course-sql.svg',
 'Data Structures & Algorithms':'/assets/course-dsa.svg',
 'Operating Systems':'/assets/course-os.svg'
};

export function resolveCourseImage(course){
 if(!course)return '/assets/course-data.webp';
 const dedicated=TRACK_ART_BY_TITLE[course.title];
 if(dedicated&&GENERIC_ARTS.has(course.image||''))return dedicated;
 return course.image||'/assets/course-data.webp';
}
