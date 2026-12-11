import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {connectDatabase,transaction} from './db.mjs';
import {hashPassword,requireValue,email,string} from './security.mjs';
import {courses,questions} from './fixtures.mjs';
export const demoPassword='Learnspace@2026';
export async function seedDemo(db){
 if(db.prepare('SELECT COUNT(*) n FROM users').get().n)return false;
 const password=await hashPassword(demoPassword);
 transaction(db,()=>{
  const users=[['admin','Morgan Ellis','admin@learnspace.local','admin'],['trainer','Kavya Rao','trainer@learnspace.local','trainer'],['trainer-two','Arjun Verma','arjun@learnspace.local','trainer'],['trainee-akash','Akash Bhagoji','trainee@learnspace.local','trainee'],['trainee-riya','Riya Shah','riya@learnspace.local','trainee'],['trainee-dev','Dev Mehta','dev@learnspace.local','trainee'],['trainee-neha','Neha Patil','neha@learnspace.local','trainee'],['trainee-karan','Karan Thomas','karan@learnspace.local','trainee'],['trainee-sara','Sara Khan','sara@learnspace.local','trainee'],['trainee-omar','Omar Ali','omar@learnspace.local','trainee'],['trainee-anaya','Anaya Jain','anaya@learnspace.local','trainee']];
  const insert=db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)');users.forEach(([id,name,address,role])=>insert.run(id,name,address,password,role));
  const seedProfiles=[
   ['admin','Platform Operations Lead','Overseeing cohort health, facilitator workflows, and accreditation readiness across TAP.','Bengaluru, IN','Asia/Kolkata','Operations & Governance','Maintain >90% cohort attendance and unblock weekly practical reviews.',['Operations','Governance','Analytics','Curriculum']],
   ['trainer','Senior DevOps & Data Facilitator','Guiding learners through data quality workflows, container internals, and hands-on spatial fabrication labs.','Bengaluru, IN','Asia/Kolkata','Coaching & Technical Tracks','Support December cohort through Docker Foundations and dataset capstone.',['Docker','Data Quality','Kubernetes','Mentoring']],
   ['trainer-two','Lead Problem Solving Instructor','Running structured debugging clinics and January cohort onboarding.','Pune, IN','Asia/Kolkata','Coaching & Systems','Build strong root-cause troubleshooting habits across foundational cohorts.',['Systems Design','SQL','Debugging']],
   ['trainee-akash','Cloud & DevOps Trainee','Documenting daily hands-on labs across containerization, SQL workflows, and 3D print preparation.','Pune, IN','Asia/Kolkata','December Cohort · DevOps','Complete Docker Swarm & Kubernetes paths and maintain an 85%+ checkpoint average.',['Docker','Linux','SQL','3D Printing']],
   ['trainee-riya','Data & Platform Trainee','Focusing on reproducible data pipelines and team retrospective documentation.','Hyderabad, IN','Asia/Kolkata','December Cohort · Data','Finish Data Foundations and pair on weekly dataset audits.',['Python','Data Cleaning','Documentation']]
  ];
  const setProfile=db.prepare('UPDATE users SET headline=?,bio=?,location=?,timezone=?,department=?,learning_goals=?,skills_json=? WHERE id=?');
  seedProfiles.forEach(([id,headline,bio,location,timezone,department,learningGoals,skills])=>setProfile.run(headline,bio,location,timezone,department,learningGoals,JSON.stringify(skills),id));
  db.prepare('INSERT INTO batches(id,name,trainer_id,starts_on) VALUES(?,?,?,?)').run('december','December cohort','trainer','2026-12-01');
  db.prepare('INSERT INTO batches(id,name,trainer_id,starts_on) VALUES(?,?,?,?)').run('january','January cohort','trainer-two','2027-01-04');
  users.filter(u=>u[3]==='trainee').forEach((u,i)=>db.prepare('INSERT INTO enrollments VALUES(?,?)').run(i<6?'december':'january',u[0]));
  for(const course of courses){
   db.prepare('INSERT INTO courses(id,owner_id,title,category,description,image,color,published) VALUES(?,?,?,?,?,?,?,1)').run(course.id,course.id==='problem'?'trainer-two':'trainer',course.title,course.category,course.description,course.image,course.color);
   course.modules.forEach((module,mi)=>{
    const mid=`${course.id}-module-${mi}`;db.prepare('INSERT INTO modules VALUES(?,?,?,?)').run(mid,course.id,module[0],mi);
    module.slice(1).forEach((title,li)=>db.prepare('INSERT INTO lessons(id,module_id,title,position,video_url,content) VALUES(?,?,?,?,?,?)').run(`${mid}-lesson-${li}`,mid,title,li,'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',`Sample lesson: ${title}. ${course.description} Review the key idea, write a question in your notes, and try it in a practical example. Replace this sample video and content with your training material.`));
   });
   db.prepare('INSERT INTO batch_courses VALUES(?,?)').run('december',course.id);
  }
  db.prepare('INSERT INTO batch_courses VALUES(?,?)').run('january','problem');
  db.prepare('INSERT INTO assessments VALUES(?,?,?,?,?,1)').run('data-checkpoint','data','trainer','Working with datasets',60);
  questions.forEach((q,i)=>db.prepare('INSERT INTO questions VALUES(?,?,?,?,?,?,?)').run(`data-question-${i}`,'data-checkpoint',i,q[0],JSON.stringify(q[1]),q[2],q[3]));
  const due=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  db.prepare('INSERT INTO assignments(id,course_id,owner_id,title,brief,due_on) VALUES(?,?,?,?,?,?)').run('dataset-exploration','data','trainer','Dataset exploration','You received a customer dataset with missing values, repeated IDs and inconsistent dates. Explain your first three checks, why they matter, and how you would document changes.',due);
  const learners=users.filter(u=>u[3]==='trainee');
  learners.forEach((learner,index)=>{
   const assigned=index<6?courses:courses.filter(c=>c.id==='problem');
   assigned.forEach(course=>{
    const count=learner[0]==='trainee-akash'?course.completed:Math.max(0,Math.min(course.total,course.completed-index+2));
    const lessons=db.prepare('SELECT l.id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=? ORDER BY m.position,l.position').all(course.id);
    lessons.slice(0,count).forEach(l=>db.prepare('INSERT INTO completions(user_id,lesson_id) VALUES(?,?)').run(learner[0],l.id));
   });
   if(index<6){
    for(let attempt=0;attempt<3;attempt++){
     const correct=Math.min(10,Math.max(2,6+attempt-(index%4))),answers=questions.map((q,i)=>i<correct?q[2]:(q[2]+1)%4);
     const start=Date.now()-(14-attempt*4)*86400000-index*3600000;
     db.prepare('INSERT INTO attempts(id,assessment_id,user_id,started_at,submitted_at,score,errors,seconds,answers_json,correct,total) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),'data-checkpoint',learner[0],start,start+650000+index*45000,correct*10,10-correct,650+index*45,JSON.stringify(answers),correct,10);
    }
    if(index===1||index===2)db.prepare('INSERT INTO submissions(id,assignment_id,user_id,response) VALUES(?,?,?,?)').run(randomUUID(),'dataset-exploration',learner[0],'I would inspect the schema and sample records, check missing values and possible duplicates in context, then confirm the date convention. I would keep the original dataset and record every transformation.');
   }
  });
  // Only a newly created demo database receives these fictional examples.
  const now=Date.now(),sessionInsert=db.prepare('INSERT INTO training_sessions VALUES(?,?,?,?,?,?,?,?,?,?)');
  sessionInsert.run('demo-session-past','december','data','Demo: data quality workshop','Fictional past session for exploring attendance.',now-2*86400000,60,'','trainer',now-3*86400000);
  sessionInsert.run('demo-session-next','december','data','Demo: dataset practice','Bring one question from your data course.',now+86400000,60,'','trainer',now);
  sessionInsert.run('demo-session-other','january','problem','Demo: problem solving clinic','A sample session for the January cohort.',now+2*86400000,45,'','trainer-two',now);
  db.prepare('INSERT INTO attendance VALUES(?,?,?,?,?,?)').run('demo-session-past','trainee-akash','present','Demo attendance record.','trainer',now-86400000);
  db.prepare('INSERT INTO announcements VALUES(?,?,?,?,?,?,?)').run('demo-update','december','Demo: your next practice session','This is a fictional batch update. Review your course notes before the next workshop.','normal','trainer',now);
  db.prepare('INSERT INTO learning_plans(id,user_id,course_id,created_by,title,instructions,target_score,due_on,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run('demo-plan','trainee-akash','data','trainer','Demo: explain your first three checks','Review the data quality lesson and write a short explanation of your checks.',null,due,now);
  db.prepare('INSERT OR IGNORE INTO practical_labs VALUES(?,?,?)').run('december','trainer',now);
  db.prepare('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)').run('admin','demo.seeded','system','initial',JSON.stringify({notice:'All initial records are fictional demo data.'}));
 });
 return true;
}
export async function bootstrap(db){
 requireValue(!db.prepare('SELECT 1 FROM users LIMIT 1').get(),409,'The database already contains users.');
 const address=email(process.env.ADMIN_EMAIL),password=string(process.env.ADMIN_PASSWORD,'ADMIN_PASSWORD',{min:12,max:128});
 db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)').run(randomUUID(),process.env.ADMIN_NAME||'Administrator',address,await hashPassword(password),'admin');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const db=connectDatabase();try{
  if(process.argv.includes('--demo')){const added=await seedDemo(db);console.log(added?'Demo database created.':'Existing database retained.');console.log('Demo emails: admin@learnspace.local, trainer@learnspace.local, trainee@learnspace.local');console.log('Demo password: '+demoPassword)}
  else{await bootstrap(db);console.log('Administrator created.');}
 }finally{db.close()}
}
