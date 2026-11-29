import CrearteForm from "./create-form/crearte-form.vue";
import EditForm from "./edit-form/edit-form.vue";
import DetailPannel from "./detail-pannel/detail-pannel.vue";

// 业务拓展 component 配置
import BusinessComponentConfig from '$businessComponentConfig'

const componentConfig = {
    createForm: {
        component: CrearteForm,
    },
    editForm: {
        component: EditForm,
    },
    detailPannel: {
        component: DetailPannel,
    }
}

export default {
    ...componentConfig,
    ...BusinessComponentConfig
};