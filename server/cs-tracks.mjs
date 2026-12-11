// Learnspace-written instruction and assessments. External lectures are optional references.
const sql='https://cs50.harvard.edu/sql/weeks/';
const algorithms='https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/resources/';
export const tracks=[
 {
  key:'sql',title:'SQL & Databases',category:'Data & analytics',art:'/assets/course-sql.svg',color:'lime',
  description:'Turn a training activity log into a reliable SQL report. Filter attempts, include learners with no submissions, and choose an index for a recurring query.',
  provider:'Harvard CS50 · Carter Zenke',source:'https://cs50.harvard.edu/sql/',
  lessons:[
   ['Filter a session log','A session row represents one attempt. WHERE filters individual rows before grouping. ORDER BY sets a reproducible result order; include a second key when the first can tie.','Use attempts(id, learner, score) with rows (1, Ada, 62), (2, Ada, 80), (3, Ravi, 80), (4, Mei, 55). Write a query for scores of at least 70, sorted by score descending then id ascending. Predict the two returned IDs.','Week 0 · Querying',sql+'0/'],
   ['Count learners with zero attempts','A left join keeps each row from the left table. An unmatched right row contributes NULL. COUNT(attempts.id) counts matched attempts, whereas COUNT(*) also counts the preserved learner row.','Add learner Noor to the roster with no attempts. Write a report that returns all four learners and their attempt counts. Check that Ada has 2 and Noor has 0.','Week 1 · Relating',sql+'1/'],
   ['Choose an index for the report','An index can speed up a selective lookup, at the cost of extra storage and work on writes. In a compound index, column order matters.','A trainer repeatedly filters by learner and sorts that learner’s attempts by score. Propose a compound index, then describe how you would compare query plans before and after adding it.','Week 5 · Optimizing',sql+'5/']
  ],
  questions:[
   ['Which predicate includes a score of exactly 70?',['score > 70','score >= 70','score < 70','score IS NULL'],1,'The inclusive lower bound is >=.'],
   ['Which table belongs on the left of a left join to include every learner?',['attempts','scores','learners','indexes'],2,'Start with the population you want to preserve.'],
   ['After a left join, which expression gives zero for a learner without attempts?',['COUNT(*)','COUNT(attempts.id)','COUNT(1)','COUNT(learners.id)'],1,'The unmatched attempt ID is NULL and COUNT(column) ignores it.'],
   ['Which index best matches WHERE learner=? ORDER BY score?',['(learner, score)','(id)','(score, id)','(score)'],0,'The leading learner key narrows the range; the next key orders scores within it.'],
   ['Which operation can become more expensive after adding an index?',['Reading an unchanged scalar','Renaming a query alias','Counting literal values','Inserting a row'],3,'A write must maintain the new index.']
  ]
 },{
  key:'dsa',title:'Data Structures & Algorithms',category:'Computer science',art:'/assets/course-dsa.svg',color:'lavender',
  description:'Build a batch roster, detect duplicate IDs and find a shortest route between study groups.',
  provider:'MIT OpenCourseWare · 6.006 teaching team',source:algorithms.replace('resources/',''),
  lessons:[
   ['Grow a roster with a dynamic array','A dynamic array stores elements in indexed slots. When capacity runs out, a larger allocation and a copy allow further appends. Doubling capacity spreads the occasional copy cost over many appends.','Start at capacity 2. Append five names. List the capacity after each append and count only the existing entries copied during each resize.','Data Structures and Dynamic Arrays',algorithms+'lecture-2-data-structures-and-dynamic-arrays/'],
   ['Detect duplicate registrations','A hash set supports average constant-time membership checks under suitable hashing assumptions. An ordered output list lets you preserve the first occurrence of each ID.','Process the IDs B7, A2, B7, C4, A2. Write pseudocode that returns first-seen IDs in input order. Trace the set after each step.','Hashing',algorithms+'lecture-4-hashing/'],
   ['Find the fewest transfers','Breadth-first search visits an unweighted graph in distance layers. Use a queue and mark a node when enqueuing it. Recording the first predecessor lets you reconstruct a shortest route.','Use edges A–B, A–C, B–D, C–E, D–F, E–F. Starting at A, visit neighbours alphabetically. List each distance layer and reconstruct the route to F.','Breadth-First Search',algorithms+'lecture-9-breadth-first-search/']
  ],
  questions:[
   ['A full array of capacity 4 doubles on append. How many existing elements move?',['1','4','5','8'],1,'The four existing entries must be copied.'],
   ['Which structure answers “have we already seen this ID?” efficiently on average?',['FIFO queue','Sorted output stream','Hash set','Call stack'],2,'A hash set is built for membership queries.'],
   ['Which structure drives breadth-first traversal?',['FIFO queue','LIFO stack','Sorted array of labels','Set of edge weights'],0,'FIFO order processes each distance layer before the next.'],
   ['When should a BFS mark a neighbour discovered to avoid duplicate enqueues?',['When printing the path','After all layers','After dequeuing its children','When first enqueuing it'],3,'Marking on discovery prevents another parent from scheduling it again.'],
   ['What does ordinary BFS minimize in an unweighted graph?',['Node labels','Number of edges','Sum of arbitrary weights','Memory use'],1,'Each layer is one edge farther from the source.']
  ]
 },{
  key:'os',title:'Operating Systems',category:'Computer science',art:'/assets/course-os.svg',color:'coral',
  description:'Trace a system call, distinguish recoverable page faults and explain how a device wakes a waiting task.',
  provider:'MIT · 6.S081 Operating System Engineering, Fall 2020',source:'https://pdos.csail.mit.edu/6.S081/2020/schedule.html',
  lessons:[
   ['Trace a system call','User programs request privileged services through a controlled entry into the kernel. The kernel validates arguments, performs the operation if allowed and returns a result to user space.','Trace a read request from an app to the kernel and back. Identify where a bad file descriptor should be rejected and what information returns to the app.','Isolation and system call entry/exit','https://www.youtube.com/watch?v=T26UuauaxWA'],
   ['Decide how to handle a page fault','A virtual address can belong to a valid mapping without a resident physical page. The kernel consults the mapping and requested access before deciding whether to supply a page or reject the access.','Compare a first write to a valid lazy-allocated writable page with a write to a read-only mapping. For each, explain whether the instruction can be retried successfully.','Page faults','https://www.youtube.com/watch?v=KSYO-gTZo0A'],
   ['Wake a blocked reader','A device can signal completion with an interrupt. The handler records the event and wakes a waiting task. Becoming runnable and actually receiving CPU time are separate events.','Draw the sequence for a trainee app waiting for disk input. Mark when it blocks, when it becomes runnable, and when its read call can return.','Interrupts','https://www.youtube.com/watch?v=zRnGNndcVEA']
  ],
  questions:[
   ['Who validates a file descriptor supplied by a user program?',['Only the application','The display driver','The kernel','The boot loader'],2,'The kernel enforces access to kernel-managed file descriptors.'],
   ['What is a system call?',['A controlled request for a kernel service','Any arithmetic instruction','A disk partition','A source-code comment'],0,'It crosses the user/kernel interface to request a service.'],
   ['Which fault can normally be resolved by supplying a new zero-filled page?',['Write to read-only code','First touch of a valid lazy anonymous page','Use of an invalid address','Privileged instruction in user mode'],1,'The valid mapping authorizes a page that has not yet been allocated.'],
   ['What can an I/O completion interrupt cause?',['Every process exits','All memory becomes writable','Every thread runs immediately','A waiting task becomes runnable'],3,'The kernel can wake a waiter after the device completes.'],
   ['Which event determines when a runnable task actually uses a CPU?',['A disk write alone','A scheduler dispatch','Closing a file','Printing the process ID'],1,'The scheduler selects a runnable task for execution.']
  ]
 }
];
