import React from 'react';

import { Screen } from '@/components/screen';
import { TaskList } from '@/components/tasks';
import WebTasks from '@/web/pages/tasks';
import { withWeb } from '@/web/route';

function MobileTasks() {
  return <Screen title="Tasks" eyebrow="Team instructions"><TaskList /></Screen>;
}

export default withWeb(MobileTasks, WebTasks);
